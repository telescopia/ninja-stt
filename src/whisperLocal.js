// whisperLocal.js - Use locally installed Whisper for transcription without file size limits

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import logger from './logger.js';

// Get the directory name in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Transcribe audio using locally installed Whisper
 * 
 * @param {string} audioFilePath - Path to the audio file
 * @param {Object} options - Transcription options
 * @returns {Promise<Object>} - Transcription result
 */
export async function transcribeAudio(audioFilePath, options = {}) {
  return new Promise((resolve, reject) => {
    // Default options
    const defaultOptions = {
      model: 'base',       // model size: tiny, base, small, medium, large
      language: null,      // language code (e.g., 'en', 'ru', 'zh'); null = auto-detect
      responseFormat: 'vtt', // output format: vtt, srt, txt, json
      temperature: 0,
      device: 'cuda'       // 'cuda' for GPU, 'cpu' for CPU
    };

    // Merge with provided options
    const mergedOptions = { ...defaultOptions, ...options };
    
    logger.info(`Starting local Whisper transcription of file: ${audioFilePath}`);
    logger.info(`Using model: ${mergedOptions.model}`);

    // Build command arguments
    const args = [
      '-m', 'whisper',
      audioFilePath,
      '--model', mergedOptions.model
    ];

    // Add language if specified
    if (mergedOptions.language) {
      args.push('--language', mergedOptions.language);
    }

    // Add output format
    if (mergedOptions.responseFormat) {
      let format = mergedOptions.responseFormat;
      // Convert format names to what whisper CLI expects
      if (format === 'vtt') format = 'vtt';
      if (format === 'srt') format = 'srt';
      if (format === 'text') format = 'txt';
      if (format === 'json') format = 'json';
      args.push('--output_format', format);
    }

    // Add device
    args.push('--device', mergedOptions.device);
    
    // Add temperature if non-zero
    if (mergedOptions.temperature > 0) {
      args.push('--temperature', mergedOptions.temperature.toString());
    }

    // Generate output filename based on input
    const baseName = path.basename(audioFilePath, path.extname(audioFilePath));
    const outputFolder = path.resolve(__dirname, '..', 'transcripts');
    const outputFormat = mergedOptions.responseFormat || 'vtt';
    
    // Ensure output directory exists
    if (!fs.existsSync(outputFolder)) {
      fs.mkdirSync(outputFolder, { recursive: true });
    }

    logger.info(`Executing Whisper command: python ${args.join(' ')}`);

    // Spawn the whisper process
    const whisperProcess = spawn('python', args, { 
      cwd: process.cwd(),
      env: process.env
    });

    let stdoutData = '';
    let stderrData = '';

    whisperProcess.stdout.on('data', (data) => {
      stdoutData += data.toString();
      logger.debug(`Whisper stdout: ${data.toString().trim()}`);
    });

    whisperProcess.stderr.on('data', (data) => {
      stderrData += data.toString();
      logger.debug(`Whisper stderr: ${data.toString().trim()}`);
    });

    whisperProcess.on('close', (code) => {
      if (code !== 0) {
        logger.error(`Whisper process exited with code ${code}`);
        logger.error(`Whisper stderr: ${stderrData}`);
        return reject(new Error(`Whisper transcription failed with code ${code}: ${stderrData}`));
      }

      logger.info('Whisper transcription completed successfully');

      // Whisper CLI saves files with specific naming pattern
      const expectedOutputFile = path.join(process.cwd(), `${baseName}.${outputFormat}`);
      
      // Read the output file if it exists
      if (fs.existsSync(expectedOutputFile)) {
        try {
          const transcriptionContent = fs.readFileSync(expectedOutputFile, 'utf8');
          
          // Move the file to the transcripts folder
          const finalOutputPath = path.join(outputFolder, `${baseName}_transcript.${outputFormat}`);
          fs.renameSync(expectedOutputFile, finalOutputPath);
          
          logger.info(`Moved transcription to: ${finalOutputPath}`);
          
          // Process result based on format
          let result;
          if (outputFormat === 'json') {
            result = JSON.parse(transcriptionContent);
          } else {
            result = transcriptionContent;
          }
          
          resolve(result);
        } catch (error) {
          logger.error(`Error reading or moving transcription file: ${error.message}`);
          reject(error);
        }
      } else {
        logger.error(`Expected output file not found: ${expectedOutputFile}`);
        reject(new Error(`Expected output file not found: ${expectedOutputFile}`));
      }
    });

    whisperProcess.on('error', (error) => {
      logger.error(`Failed to start Whisper process: ${error.message}`);
      reject(error);
    });
  });
}
