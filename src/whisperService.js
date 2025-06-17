// whisperService.js - OpenAI Whisper API integration for speech-to-text

import fs from 'fs';
import path from 'path';
import axios from 'axios';
import FormData from 'form-data';
import logger from './logger.js';
import config from './config.js';

/**
 * Transcribe an audio file using OpenAI's Whisper API
 * 
 * @param {string} audioFilePath - Path to the audio file to transcribe
 * @param {Object} options - Additional options for the transcription
 * @returns {Promise<Object>} - Transcription result
 */
export async function transcribeAudio(audioFilePath, options = {}) {
  const apiKey = process.env.OPENAI_API_KEY;
  
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set in environment variables');
  }
  
  if (!fs.existsSync(audioFilePath)) {
    throw new Error(`Audio file not found at path: ${audioFilePath}`);
  }
  
  try {
    logger.info(`Starting transcription of file: ${audioFilePath}`);    // Prepare form data
    const formData = new FormData();
    formData.append('file', fs.createReadStream(audioFilePath));
    formData.append('model', options.model || config.openai.model);
    
    // Determine response format - allow overriding for VTT output
    const responseFormat = options.responseFormat || config.openai.responseFormat;
    formData.append('response_format', responseFormat);
    
    // Add optional parameters if provided
    if (options.language || config.openai.language) {
      formData.append('language', options.language || config.openai.language);
    }
    
    if (options.prompt || config.openai.prompt) {
      formData.append('prompt', options.prompt || config.openai.prompt);
    }
    
    if (options.temperature !== undefined || config.openai.temperature !== undefined) {
      formData.append('temperature', options.temperature !== undefined ? 
        options.temperature : config.openai.temperature);
    }
    
    // Log the API request (excluding sensitive data)
    logger.debug('Making API request to OpenAI Whisper', {
      endpoint: config.openai.apiEndpoint,
      model: options.model || config.openai.model,
      responseFormat: options.responseFormat || config.openai.responseFormat,
      fileSize: fs.statSync(audioFilePath).size
    });
      logger.info('Uploading to OpenAI Whisper API...');
    
    // Make the API request using axios (same as working test script)
    const response = await axios.post(config.openai.apiEndpoint, formData, {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        ...formData.getHeaders()
      },
      timeout: 300000, // 5 minute timeout
      maxContentLength: Infinity,
      maxBodyLength: Infinity
    });
    
    // Parse the response based on the response format
    let result = response.data;
    
    logger.info('Transcription completed successfully');
    logger.debug('Received transcription data', { responseFormat });
    
    return result;
  } catch (error) {
    logger.error(`Transcription failed: ${error.message}`);
    throw error;
  }
}
