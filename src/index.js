// index.js - Main script for speech-to-text transcription

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { transcribeAudio } from './whisperService.js';
import { saveTranscription } from './outputFormatter.js';
import logger from './logger.js';
import defaultConfig from './config.js';

// Load environment variables from .env file
dotenv.config();

// Get the directory name
const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Load user settings and merge with default configuration
 * 
 * @returns {Object} - Merged configuration
 */
function loadSettings() {
  try {
    const settingsPath = path.resolve(__dirname, '..', 'settings.json');
    
    if (fs.existsSync(settingsPath)) {
      const userSettings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      logger.info('Loaded user settings from settings.json');
      
      // Deep merge user settings with default config
      return {
        ...defaultConfig,
        ...userSettings,
        openai: {
          ...defaultConfig.openai,
          ...(userSettings.openai || {})
        },
        logging: {
          ...defaultConfig.logging,
          ...(userSettings.logging || {})
        }
      };
    }
  } catch (error) {
    logger.warn(`Failed to load settings.json: ${error.message}`);
  }
  
  return defaultConfig;
}

/**
 * Main function to transcribe audio file
 */
async function main() {
  try {
    logger.info('Starting speech-to-text transcription process');
    
    // Load settings
    const config = loadSettings();
    
    // Validate audio file path
    const audioFilePath = path.resolve(__dirname, '..', config.audioFilePath);
    
    if (!fs.existsSync(audioFilePath)) {
      logger.error(`Audio file not found: ${audioFilePath}`);
      process.exit(1);
    }
    
    logger.info(`Processing audio file: ${audioFilePath}`);
    
    // Options for transcription
    const options = {
      model: config.openai.model,
      responseFormat: config.openai.responseFormat,
      language: config.openai.language,
      prompt: config.openai.prompt,
      temperature: config.openai.temperature
    };
    
    // Transcribe the audio
    const transcription = await transcribeAudio(audioFilePath, options);
    
    // Generate a base filename from the input file
    const inputFileName = path.basename(audioFilePath, path.extname(audioFilePath));
    const outputPath = path.resolve(__dirname, '..', config.outputPath);
    
    // Save the transcription in the specified format
    const savedFilePath = await saveTranscription(
      transcription,
      outputPath,
      config.outputFormat,
      `${inputFileName}_transcript`
    );
    
    logger.info(`Transcription process completed successfully`);
    logger.info(`Output saved to: ${savedFilePath}`);
    
  } catch (error) {
    logger.error(`Transcription process failed: ${error.message}`);
    process.exit(1);
  }
}

// Execute the main function
main();
