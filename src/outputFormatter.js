// outputFormatter.js - Handle saving transcription results in various formats

import fs from 'fs';
import path from 'path';
import logger from './logger.js';

/**
 * Save transcription data to a file in the specified format
 * 
 * @param {Object|string} data - Transcription data from the API
 * @param {string} outputPath - Directory to save the output file
 * @param {string} format - Format to save (json, txt, docx)
 * @param {string} filename - Base filename (without extension)
 * @returns {string} - Path to the saved file
 */
export async function saveTranscription(data, outputPath, format = 'json', filename = null) {
  // Ensure output directory exists
  if (!fs.existsSync(outputPath)) {
    fs.mkdirSync(outputPath, { recursive: true });
  }
  
  // Generate filename if not provided
  const baseFilename = filename || `transcript_${new Date().toISOString().replace(/[:.]/g, '-')}`;
  let fullFilename;
  let content;
  
  // Handle different output formats
  switch (format.toLowerCase()) {
    case 'json':
      fullFilename = `${baseFilename}.json`;
      
      // If the data is already a string, try to parse it
      content = typeof data === 'string' ? JSON.stringify(JSON.parse(data), null, 2) : JSON.stringify(data, null, 2);
      break;
      
    case 'txt':
      fullFilename = `${baseFilename}.txt`;
      
      // Extract the text content based on the data structure
      if (typeof data === 'string') {
        content = data;
      } else if (data.text) {
        content = data.text;
      } else if (data.transcript) {
        content = data.transcript;
      } else {
        // Default fallback for unknown structure
        content = JSON.stringify(data);
        logger.warn('Unknown data structure for TXT format, using JSON stringified content');
      }
      break;
      
    case 'docx':
      // Note: For proper DOCX support, you would need a library like 'docx'
      // This is a placeholder implementation
      logger.warn('DOCX format not fully implemented, saving as TXT instead');
      fullFilename = `${baseFilename}.txt`;
      
      // Extract text similar to txt case
      if (typeof data === 'string') {
        content = data;
      } else if (data.text) {
        content = data.text;
      } else if (data.transcript) {
        content = data.transcript;
      } else {
        content = JSON.stringify(data);
      }
      break;
      
    default:
      logger.warn(`Unsupported output format: ${format}, using JSON instead`);
      fullFilename = `${baseFilename}.json`;
      content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  }
  
  // Create the full file path and write the content
  const outputFilePath = path.join(outputPath, fullFilename);
  
  try {
    fs.writeFileSync(outputFilePath, content);
    logger.info(`Transcription saved to ${outputFilePath}`);
    return outputFilePath;
  } catch (error) {
    logger.error(`Failed to save transcription: ${error.message}`);
    throw error;
  }
}
