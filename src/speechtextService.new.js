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
  const language = options.language || config.speechtext.language;
  
  // Create the URL with API key as query parameter
  const url = new URL(config.speechtext.uploadEndpoint);
  url.searchParams.append('key', apiKey);
  url.searchParams.append('language', language);
  
  // Add speaker diarization if enabled
  if (options.enableSpeakerDiarization || config.speechtext.enableSpeakerDiarization) {
    url.searchParams.append('diarization', 'true');
  }
  
  // Add word details if enabled (for word-level timing)
  if (options.enableWordDetails || config.speechtext.enableWordDetails) {
    url.searchParams.append('word_details', 'true');
  }
  
  // Add punctuation
  url.searchParams.append('punctuation', 'true');
  
  // Log request details for debugging (mask the API key for security)
  const maskedUrl = url.toString().replace(apiKey, `${apiKey.substring(0, 5)}...${apiKey.substring(apiKey.length - 5)}`);
  logger.debug('SpeechText.AI request prepared', {
    url: maskedUrl,
    language,
    fileName,
    fileSize: fileBuffer.length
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
  
  return response.json();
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
  
  // Create the URL with API key as query parameter
  const url = new URL(config.speechtext.resultEndpoint);
  url.searchParams.append('key', apiKey);
  url.searchParams.append('task', transcriptionId);
  
  for (let i = 0; i < maxPolls; i++) {
    logger.debug(`Polling for transcription status (${i+1}/${maxPolls})`);
    
    const response = await fetch(url.toString());
    
    if (!response.ok) {
      const errorData = await response.text();
      logger.error('SpeechText.AI status check failed', {
        statusCode: response.status,
        statusText: response.statusText,
        errorData: errorData.substring(0, 500)
      });
      throw new Error(`SpeechText.AI status check failed with status ${response.status}: ${errorData}`);
    }
    
    const result = await response.json();
    
    // Check if transcription is complete
    if (result.status === 'finished') {
      logger.info('SpeechText.AI transcription completed successfully');
      return result;
    } else if (result.status === 'failed') {
      throw new Error(`SpeechText.AI transcription failed: ${result.error || 'Unknown error'}`);
    }
    
    // If still processing, wait before trying again
    await new Promise(resolve => setTimeout(resolve, pollingInterval));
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
    } else {
      // If no timing information, just use the full transcript
      segments = [{
        id: 0,
        start: 0,
        end: 0,
        text: text
      }];
    }
    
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
    
    // Return minimal result to avoid breaking the flow
    return {
      text: transcription.results?.transcript || 'Error formatting transcription',
      segments: [],
      language: options.language || config.speechtext.language
    };
  }
}
