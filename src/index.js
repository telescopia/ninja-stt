// index.js - Main script for speech-to-text transcription

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { transcribeAudio as transcribeWithWhisper } from './whisperService.js';
import { transcribeAudio as transcribeWithAnthropic } from './anthropicService.js';
import { transcribeAudio as transcribeWithSpeechText } from './speechtextService.js';
import { saveTranscription } from './outputFormatter.js';
import logger from './logger.js';
import defaultConfig from './config.js';

// Load environment variables from .env file
dotenv.config();

// Get the directory name
const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Parse command line arguments
 * 
 * @returns {Object} - Parsed command line arguments
 */
function parseCommandLineArgs() {
  const args = {};
  process.argv.forEach((arg, index, array) => {
    if ((arg === '-f' || arg === '--file') && array[index + 1]) {
      args.audioFile = array[index + 1];
    }
    if ((arg === '-l' || arg === '--language') && array[index + 1]) {
      args.language = array[index + 1];
    }
    if (arg === '--auto') {
      args.auto = true;
    }
  });
  return args;
}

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
        speechtext: {
          ...defaultConfig.speechtext,
          ...(userSettings.speechtext || {})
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
 * Generate a safe filename from audio file name
 */
function generateLogFileName(audioFilePath) {
  const baseName = path.basename(audioFilePath, path.extname(audioFilePath));
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').split('T')[0] + '_' + 
                   new Date().toISOString().replace(/[:.]/g, '-').split('T')[1].split('-')[0];
  const safeBaseName = baseName.replace(/[^a-zA-Z0-9\-_\[\]]/g, '_');
  return `${safeBaseName}_${timestamp}.log`;
}

/**
 * Auto-detect the most recent audio file in samples/compressed folder
 * 
 * @returns {string|null} - Path to the most recent audio file or null if none found
 */
function autoDetectCompressedFile() {
  const compressedDir = path.resolve(__dirname, '..', 'samples', 'compressed');
  
  if (!fs.existsSync(compressedDir)) {
    logger.info('Auto-detection: samples/compressed folder not found');
    return null;
  }
  
  // Supported audio file extensions
  const audioExtensions = ['.mp3', '.m4a', '.wav', '.mp4', '.webm', '.ogg', '.flac'];
  
  try {
    const files = fs.readdirSync(compressedDir)
      .filter(file => {
        const ext = path.extname(file).toLowerCase();
        return audioExtensions.includes(ext);
      })
      .map(file => {
        const filePath = path.join(compressedDir, file);
        const stats = fs.statSync(filePath);
        return {
          name: file,
          path: filePath,
          mtime: stats.mtime
        };
      })
      .sort((a, b) => b.mtime - a.mtime); // Sort by modification time, newest first
    
    if (files.length === 0) {
      logger.info('Auto-detection: No audio files found in samples/compressed');
      return null;
    }
    
    const selectedFile = files[0];
    logger.info(`Auto-detection: Found ${files.length} audio file(s), selecting most recent: ${selectedFile.name}`);
    
    return path.relative(path.resolve(__dirname, '..'), selectedFile.path);
  } catch (error) {
    logger.error(`Auto-detection failed: ${error.message}`);
    return null;
  }
}

/**
 * Main function to transcribe audio file
 */
async function main() {
  const startTime = Date.now();
  
  try {
    // Parse command line arguments
    const args = parseCommandLineArgs();
    
    // Load settings
    const config = loadSettings();    // Override audio file path with command line argument if provided
    if (args.audioFile) {
      config.audioFilePath = args.audioFile;
    } else if (args.auto) {
      // Auto-detect the most recent audio file if --auto flag is set
      const detectedFile = autoDetectCompressedFile();
      if (detectedFile) {
        config.audioFilePath = detectedFile;
        logger.info(`Auto-mode: Using detected file: ${detectedFile}`);
      } else {
        logger.error('Auto-mode: No audio files found in samples/compressed folder');
        process.exit(1);
      }
    }
    
    // Override language with command line argument if provided
    if (args.language) {
      if (config.openai) {
        config.openai.language = args.language;
      }
      if (config.speechtext) {
        // Convert simple language codes to BCP-47 format for SpeechText
        const languageMap = {
          'en': 'en-US',
          'ru': 'ru-RU',
          'es': 'es-ES',
          'fr': 'fr-FR',
          'de': 'de-DE',
          'zh': 'zh-CN'
        };
        config.speechtext.language = languageMap[args.language] || args.language;
      }
      logger.info(`Language override: ${args.language}`);
    }
    
    // Validate audio file path
    const audioFilePath = path.resolve(__dirname, '..', config.audioFilePath);
    
    if (!fs.existsSync(audioFilePath)) {
      console.error(`Audio file not found: ${audioFilePath}`);
      process.exit(1);
    }
    
    // Set up custom log file for this run
    const logFileName = generateLogFileName(audioFilePath);
    logger.setLogFileName(logFileName);
    
    logger.info('='.repeat(80));
    logger.info('Starting speech-to-text transcription process');
    logger.info(`Audio file: ${path.basename(audioFilePath)}`);
    logger.info(`Log file: ${logFileName}`);
    logger.info(`Start time: ${new Date().toISOString()}`);
    logger.info('='.repeat(80));
    
    logger.info(`Processing audio file: ${audioFilePath}`);
      // Select API service based on serviceProvider setting
    const serviceProvider = config.serviceProvider || 'openai';
    logger.info(`Using ${serviceProvider} as the speech-to-text service provider`);
    
    let transcription;
    const transcriptionStartTime = Date.now();
    
    if (serviceProvider === 'speechtext') {
      // Options for SpeechText.AI transcription
      const options = {
        language: config.speechtext?.language || 'en',
        enableSpeakerDiarization: config.speechtext?.enableSpeakerDiarization,
        enableWordDetails: config.speechtext?.enableWordDetails,
        enableAutoDetectLanguage: config.speechtext?.enableAutoDetectLanguage
      };
      
      // Transcribe with SpeechText.AI
      transcription = await transcribeWithSpeechText(audioFilePath, options);
    } else if (serviceProvider === 'anthropic') {
      // Options for Anthropic transcription
      const options = {
        model: config.anthropic?.model,
        language: config.anthropic?.language,
        prompt: config.anthropic?.prompt,
        maxTokens: config.anthropic?.maxTokens
      };
      
      // Transcribe with Anthropic
      transcription = await transcribeWithAnthropic(audioFilePath, options);
    } else {
      // Default to OpenAI Whisper
      const options = {
        model: config.openai.model,
        responseFormat: config.openai.responseFormat,
        language: config.openai.language,
        prompt: config.openai.prompt,
        temperature: config.openai.temperature
      };
      
      // Transcribe with OpenAI
      transcription = await transcribeWithWhisper(audioFilePath, options);
    }
    
    const transcriptionTime = Date.now() - transcriptionStartTime;
    logger.info(`Transcription completed in ${(transcriptionTime / 1000).toFixed(2)} seconds`);
    
    // Generate a base filename from the input file
    const inputFileName = path.basename(audioFilePath, path.extname(audioFilePath));
    const outputPath = path.resolve(__dirname, '..', config.outputPath);
    
    // Save the transcription in the specified format
    const saveStartTime = Date.now();
    const savedFilePath = await saveTranscription(
      transcription,
      outputPath,
      config.outputFormat,
      `${inputFileName}_transcript`
    );
    
    const saveTime = Date.now() - saveStartTime;
    const totalTime = Date.now() - startTime;
    
    logger.info(`File save completed in ${(saveTime / 1000).toFixed(2)} seconds`);
    logger.info('='.repeat(80));
    logger.info(`Transcription process completed successfully`);
    logger.info(`Output saved to: ${savedFilePath}`);
    logger.info(`Total processing time: ${(totalTime / 1000).toFixed(2)} seconds`);
    logger.info(`End time: ${new Date().toISOString()}`);
    logger.info('='.repeat(80));
    
  } catch (error) {
    const totalTime = Date.now() - startTime;
    logger.error('='.repeat(80));
    logger.error(`Transcription process failed: ${error.message}`);
    logger.error(`Total time before failure: ${(totalTime / 1000).toFixed(2)} seconds`);
    logger.error(`End time: ${new Date().toISOString()}`);
    logger.error('='.repeat(80));
    process.exit(1);
  } finally {
    // Reset logger to default behavior for any subsequent operations
    logger.resetLogFileName();
  }
}

// Execute the main function
main();
