// speechtextService.js - SpeechText.AI API integration for speech-to-text

import fs from 'fs';
import path from 'path';
import fetch from 'node-fetch';
import logger from './logger.js';
import config from './config.js';

/**
 * Transcribe an audio file using SpeechText.AI API
 * 
 * @param {string} audioFilePath - Path to the audio file to transcribe
 * @param {Object} options - Additional options for the transcription
 * @returns {Promise<Object>} - Transcription result
 */
export async function transcribeAudio(audioFilePath, options = {}) {
  const apiKey = process.env.SPEECHTEXT_API_KEY;
  
  if (!apiKey) {
    throw new Error('SPEECHTEXT_API_KEY is not set in environment variables');
  }
  
  if (!fs.existsSync(audioFilePath)) {
    throw new Error(`Audio file not found at path: ${audioFilePath}`);
  }
  
  try {
    logger.info(`Starting transcription of file: ${audioFilePath} using SpeechText.AI API`);
    
    // Step 1: Upload the file to SpeechText.AI
    const uploadResponse = await uploadFile(audioFilePath, apiKey, options);
    const { id } = uploadResponse;
    
    if (!id) {
      throw new Error('Failed to get transcription id from SpeechText.AI');
    }
    
    logger.info(`File uploaded to SpeechText.AI. Transcription ID: ${id}`);
    
    // Step 2: Wait for transcription to complete
    const transcription = await waitForTranscription(id, apiKey);
    
    logger.info('Transcription completed successfully using SpeechText.AI API');
    return formatTranscription(transcription, options);
  } catch (error) {
    logger.error(`SpeechText.AI transcription failed: ${error.message}`);
    throw error;
  }
}

/**
 * Upload file to SpeechText.AI for transcription
 * 
 * @param {string} audioFilePath - Path to the audio file
 * @param {string} apiKey - SpeechText.AI API key
 * @param {Object} options - Additional options for the transcription
 * @returns {Promise<Object>} - Response with transcription_id
 */
async function uploadFile(audioFilePath, apiKey, options = {}) {
  // Read file as buffer
  const fileBuffer = fs.readFileSync(audioFilePath);
  const fileName = path.basename(audioFilePath);
  const fileExtension = path.extname(audioFilePath).replace('.', ''); // Get extension without dot
  const language = options.language || config.speechtext.language;
  
  // Create the URL with API key as query parameter
  const url = new URL(config.speechtext.uploadEndpoint);
  url.searchParams.append('key', apiKey);
  url.searchParams.append('language', language);
  
  // Add speaker diarization if enabled
  if (options.enableSpeakerDiarization || config.speechtext.enableSpeakerDiarization) {
    url.searchParams.append('diarization', 'true');
  }
  
  // Add punctuation (important for accurate transcription)
  url.searchParams.append('punctuation', 'true');
  
  // Specify the file format if known
  if (fileExtension) {
    url.searchParams.append('format', fileExtension);
  }
  
  // Log request details for debugging (mask the API key for security)
  const maskedUrl = url.toString().replace(apiKey, `${apiKey.substring(0, 5)}...${apiKey.substring(apiKey.length - 5)}`);
  logger.debug('SpeechText.AI request prepared', {
    url: maskedUrl,
    language,
    fileName,
    fileSize: fileBuffer.length,
    format: fileExtension || 'auto-detect'
  });
  
  // Make the request with Content-Type as octet-stream
  const response = await fetch(url.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': fileBuffer.length.toString()
    },
    body: fileBuffer
  });
  
  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.text();
    } catch (err) {
      errorData = `Failed to read error response: ${err.message}`;
    }
    
    logger.error('SpeechText.AI upload failed', {
      statusCode: response.status,
      statusText: response.statusText,
      errorData: errorData.substring(0, 500) // Truncate if too long
    });
    
    throw new Error(`SpeechText.AI upload failed with status ${response.status}: ${errorData}`);
  }
  
  // Parse the JSON response
  const result = await response.json();
  logger.debug('SpeechText.AI upload response', { 
    id: result.id,
    created_at: result.created_at,
    status: result.status
  });
  
  return result;
}

/**
 * Poll SpeechText.AI API until transcription is complete
 * 
 * @param {string} transcriptionId - ID of the transcription job
 * @param {string} apiKey - SpeechText.AI API key
 * @returns {Promise<Object>} - Transcription result
 */
async function waitForTranscription(transcriptionId, apiKey) {
  const maxPolls = config.speechtext.maxPolls || 30;
  const pollingInterval = config.speechtext.pollingInterval || 5000; // milliseconds
  
  for (let i = 0; i < maxPolls; i++) {
    logger.debug(`Polling for transcription status (${i+1}/${maxPolls})`);
    
    // First, check status using the results endpoint
    const statusUrl = new URL(config.speechtext.resultEndpoint);
    statusUrl.searchParams.append('key', apiKey);
    statusUrl.searchParams.append('task', transcriptionId);
    
    try {
      const response = await fetch(statusUrl.toString());
      
      if (!response.ok) {
        const errorData = await response.text();
        logger.error('SpeechText.AI status check failed', {
          statusCode: response.status,
          statusText: response.statusText,
          errorData: errorData.substring(0, 500)
        });
        
        // If we get a 404, the task may still be processing
        if (response.status === 404) {
          logger.debug('Task still processing (404 response)');
          await new Promise(resolve => setTimeout(resolve, pollingInterval));
          continue;
        }
        
        throw new Error(`SpeechText.AI status check failed with status ${response.status}: ${errorData}`);
      }
      
      // Successfully got a response, parse it
      const result = await response.json();
      
      // If status is there but not "finished", it's still processing
      if (result.status && result.status !== 'finished') {
        logger.debug(`Task status: ${result.status}`);
        
        if (result.status === 'failed') {
          throw new Error(`SpeechText.AI transcription failed: ${result.error || 'Unknown error'}`);
        }
        
        // Wait before checking again
        await new Promise(resolve => setTimeout(resolve, pollingInterval));
        continue;
      }
      
      // If we have results, the transcription is complete
      if (result.results) {
        logger.info('SpeechText.AI transcription completed successfully');
        return result;
      }
      
      // If we got here, something unusual happened
      logger.debug('Unexpected response format:', result);
      await new Promise(resolve => setTimeout(resolve, pollingInterval));
      
    } catch (error) {
      if (error.message.includes('transcription failed')) {
        // This is a specific error we want to propagate
        throw error;
      }
      
      // For other errors (like network issues), log and continue polling
      logger.error(`Error checking transcription status: ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, pollingInterval));
    }
  }
  
  throw new Error(`Transcription timed out after ${maxPolls} polling attempts`);
}

/**
 * Format the SpeechText.AI response to match our expected structure
 * 
 * @param {Object} transcription - Raw transcription from SpeechText.AI
 * @param {Object} options - Options used for the transcription
 * @returns {Object} - Formatted transcription result
 */
function formatTranscription(transcription, options = {}) {
  // Basic validation
  if (!transcription || !transcription.results) {
    logger.warn('Unexpected response format from SpeechText.AI');
    logger.debug('Raw response:', transcription);
    return { text: 'Transcription format error' };
  }
  
  try {
    const text = transcription.results.transcript || '';
    
    // Extract segments from words with timing information
    let segments = [];
    
    // Use word_time_offsets if available for detailed timing
    if (transcription.results.word_time_offsets && Array.isArray(transcription.results.word_time_offsets)) {
      // Group words into segments (e.g. by punctuation or max length)
      const wordGroups = [];
      let currentGroup = [];
      let currentGroupText = '';
      let currentSpeaker = null;
      
      transcription.results.word_time_offsets.forEach(word => {
        // Check if the word has speaker information and it's different from current speaker
        if (word.speaker && currentSpeaker !== null && word.speaker !== currentSpeaker) {
          // Start a new segment for a new speaker
          if (currentGroup.length > 0) {
            const firstWord = currentGroup[0];
            const lastWord = currentGroup[currentGroup.length - 1];
            
            wordGroups.push({
              start: firstWord.start_time,
              end: lastWord.end_time,
              text: currentGroupText.trim(),
              speaker: currentSpeaker
            });
            
            currentGroup = [];
            currentGroupText = '';
          }
        }
        
        currentGroup.push(word);
        currentGroupText += (currentGroupText ? ' ' : '') + word.word;
        currentSpeaker = word.speaker || currentSpeaker;
        
        // Split on punctuation or max length
        if (word.word.match(/[.!?]$/) || currentGroup.length > 20) {
          if (currentGroup.length > 0) {
            const firstWord = currentGroup[0];
            const lastWord = currentGroup[currentGroup.length - 1];
            
            wordGroups.push({
              start: firstWord.start_time,
              end: lastWord.end_time,
              text: currentGroupText.trim(),
              speaker: currentSpeaker
            });
            
            currentGroup = [];
            currentGroupText = '';
          }
        }
      });
      
      // Add any remaining words
      if (currentGroup.length > 0) {
        const firstWord = currentGroup[0];
        const lastWord = currentGroup[currentGroup.length - 1];
        
        wordGroups.push({
          start: firstWord.start_time,
          end: lastWord.end_time,
          text: currentGroupText.trim(),
          speaker: currentSpeaker
        });
      }
      
      segments = wordGroups.map((group, index) => ({
        id: index,
        start: group.start,
        end: group.end,
        text: group.text,
        speaker: group.speaker || 'unknown'
      }));
    } 
    // If no word time offsets but we have utterances (speaker segments)
    else if (transcription.results.utterances && Array.isArray(transcription.results.utterances)) {
      segments = transcription.results.utterances.map((utterance, index) => ({
        id: index,
        start: utterance.start,
        end: utterance.end,
        text: utterance.text,
        speaker: utterance.speaker || 'unknown'
      }));
    }
    else {
      // If no timing information, just use the full transcript
      segments = [{
        id: 0,
        start: 0,
        end: transcription.results.duration || 0,
        text: text
      }];
    }
    
    // Log successful parsing
    logger.debug('Successfully formatted SpeechText.AI response', {
      textLength: text.length,
      segmentCount: segments.length,
      hasWordTimeOffsets: !!transcription.results.word_time_offsets,
      hasUtterances: !!transcription.results.utterances
    });
    
    // Return formatted result in a structure similar to Whisper API
    return {
      text,
      segments,
      language: transcription.results.language || options.language || config.speechtext.language,
      duration: transcription.results.duration || 0,
      provider: 'speechtext'
    };
  } catch (error) {
    logger.error(`Failed to format SpeechText.AI response: ${error.message}`);
    logger.debug('Error details:', error);
    logger.debug('Raw response excerpt:', JSON.stringify(transcription).substring(0, 500) + '...');
    
    // Return minimal result to avoid breaking the flow
    return {
      text: transcription.results?.transcript || 'Error formatting transcription',
      segments: [],
      language: options.language || config.speechtext.language,
      provider: 'speechtext'
    };
  }
}