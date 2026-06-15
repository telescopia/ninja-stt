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

  const maxRetries = 3;
  const retryableStatuses = [500, 502, 503, 429];

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logger.info(`Starting transcription of file: ${audioFilePath}${attempt > 1 ? ` (attempt ${attempt}/${maxRetries})` : ''}`);

      const formData = new FormData();
      formData.append('file', fs.createReadStream(audioFilePath));
      formData.append('model', options.model || config.openai.model);
      
      const responseFormat = options.responseFormat || config.openai.responseFormat;
      formData.append('response_format', responseFormat);
      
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
      
      logger.debug('Making API request to OpenAI Whisper', {
        endpoint: config.openai.apiEndpoint,
        model: options.model || config.openai.model,
        responseFormat: options.responseFormat || config.openai.responseFormat,
        fileSize: fs.statSync(audioFilePath).size
      });

      logger.info('Uploading to OpenAI Whisper API...');
      
      const response = await axios.post(config.openai.apiEndpoint, formData, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          ...formData.getHeaders()
        },
        timeout: 300000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });
      
      logger.info('Transcription completed successfully');
      logger.debug('Received transcription data', { responseFormat });
      
      return response.data;
    } catch (error) {
      const status = error.response?.status;

      if (error.response) {
        logger.error(`Transcription failed: HTTP ${status} - ${error.response.statusText}`);
        logger.error(`Response data: ${JSON.stringify(error.response.data)}`);
      } else if (error.code) {
        logger.error(`Transcription failed: ${error.code} - ${error.message}`);
      } else {
        logger.error(`Transcription failed: ${error.message}`);
      }

      const isRetryable = retryableStatuses.includes(status) || error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT';

      if (isRetryable && attempt < maxRetries) {
        const waitSec = attempt * 15;
        logger.info(`Retryable error, waiting ${waitSec}s before attempt ${attempt + 1}/${maxRetries}...`);
        await new Promise(resolve => setTimeout(resolve, waitSec * 1000));
      } else {
        throw error;
      }
    }
  }
}
