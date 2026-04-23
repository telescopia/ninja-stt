// outputFormatter.js - Handle saving transcription results in various formats

import fs from 'fs';
import path from 'path';
import logger from './logger.js';
import autoCombineVtt from './autoVttCombiner.js';

/**
 * Extract plain text from VTT content, preserving speaker names.
 * Only prints the speaker name when it changes from the previous line.
 * 
 * @param {string} vttContent - Raw VTT string
 * @returns {string} - Plain text transcript with speaker labels
 */
function extractTextFromVtt(vttContent) {
  const lines = vttContent.split('\n');
  const result = [];
  let lastSpeaker = null;
  let currentTimestamp = null;
  let newSegment = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === 'WEBVTT') continue;

    const tsMatch = trimmed.match(/^(\d{2}:\d{2}(?::\d{2})?\.\d{3})\s*-->/);
    if (tsMatch) {
      currentTimestamp = tsMatch[1].replace(/\.\d{3}$/, '');
      newSegment = true;
      continue;
    }

    const speakerMatch = trimmed.match(/^<v\s+([^>]+)>/);
    const speaker = speakerMatch ? speakerMatch[1] : null;
    const text = trimmed.replace(/<[^>]+>/g, '').trim();
    if (!text) continue;

    if (speaker && speaker !== lastSpeaker) {
      if (result.length > 0) result.push('');
      const ts = currentTimestamp ? ` [${currentTimestamp}]` : '';
      result.push(`${speaker}${ts}:`);
      lastSpeaker = speaker;
      newSegment = false;
    } else if (newSegment && !speaker && result.length > 0) {
      result.push('');
      newSegment = false;
    }

    result.push(text);
  }

  return result.join('\n');
}

/**
 * Format time in seconds to a readable timestamp (HH:MM:SS)
 * 
 * @param {number} timeInSeconds - Time in seconds
 * @returns {string} - Formatted time string
 */
function formatTimestamp(timeInSeconds) {
  const hours = Math.floor(timeInSeconds / 3600);
  const minutes = Math.floor((timeInSeconds % 3600) / 60);
  const seconds = Math.floor(timeInSeconds % 60);
  
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Format time in seconds to WebVTT timestamp format (HH:MM:SS.mmm)
 * 
 * @param {number} timeInSeconds - Time in seconds
 * @returns {string} - Formatted VTT timestamp
 */
function formatVttTimestamp(timeInSeconds) {
  const hours = Math.floor(timeInSeconds / 3600);
  const minutes = Math.floor((timeInSeconds % 3600) / 60);
  const seconds = Math.floor(timeInSeconds % 60);
  const milliseconds = Math.round((timeInSeconds % 1) * 1000);
  
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${milliseconds.toString().padStart(3, '0')}`;
}

/**
 * Create WebVTT formatted content from transcription data
 * 
 * @param {Object} data - Transcription data
 * @returns {string} - WebVTT formatted content
 */
function createVttFromTranscription(data) {
  // Start with the WebVTT header
  let content = 'WEBVTT\n\n';
  
  // If the data doesn't have segments, return a basic VTT
  if (!data.segments || !Array.isArray(data.segments) || data.segments.length === 0) {
    content += '00:00:00.000 --> 00:00:10.000\n';
    content += data.text || 'No transcription available';
    return content;
  }
  
  // Process each segment
  data.segments.forEach((segment, index) => {
    const startTime = formatVttTimestamp(segment.start);
    const endTime = formatVttTimestamp(segment.end);
    
    content += `${startTime} --> ${endTime}\n`;
    
    // Add speaker identification if available
    if (segment.speaker) {
      content += `<v ${segment.speaker}>${segment.text}</v>\n\n`;
    } else {
      content += `${segment.text}\n\n`;
    }
  });
  
  return content;
}

/**
 * Create a rich text formatted transcript with timestamps from Whisper JSON output
 * 
 * @param {Object} data - Whisper API response data
 * @returns {string} - Formatted transcript with timestamps
 */
function createRichTextTranscript(data) {
  // Check if we have the expected structure
  if (!data || !data.segments || !Array.isArray(data.segments)) {
    logger.warn('Invalid data structure for rich text formatting');
    return data.text || JSON.stringify(data);
  }
  
  const lines = [];
  
  // Add header with metadata
  lines.push('# Transcript');
  lines.push(`Language: ${data.language || 'Unknown'}`);
  lines.push(`Duration: ${formatTimestamp(data.duration || 0)}`);
  lines.push('');
  lines.push('---');
  lines.push('');
    // Process each segment with timestamps and speaker information if available
  data.segments.forEach(segment => {
    const startTime = formatTimestamp(segment.start);
    const endTime = formatTimestamp(segment.end);
    
    // Include speaker information if available (from SpeechText.AI)
    if (segment.speaker) {
      lines.push(`[${startTime} - ${endTime}] Speaker ${segment.speaker}: ${segment.text.trim()}`);
    } else {
      lines.push(`[${startTime} - ${endTime}] ${segment.text.trim()}`);
    }
    
    lines.push('');  // Add empty line between segments for readability
  });
  
  return lines.join('\n');
}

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
  switch (format.toLowerCase()) {    case 'json':
      fullFilename = `${baseFilename}.json`;
      
      // If the data is already a string, try to parse it
      content = typeof data === 'string' ? JSON.stringify(JSON.parse(data), null, 2) : JSON.stringify(data, null, 2);
      break;
      
    case 'vtt':
      fullFilename = `${baseFilename}.vtt`;
      
      // If the data is from Whisper API in VTT format, use it directly
      if (typeof data === 'string' && data.trim().startsWith('WEBVTT')) {
        content = data;
      } else {
        // Try to convert from JSON structure to VTT format
        content = createVttFromTranscription(data);
        logger.info('Created VTT transcript from JSON data');
      }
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
      
    case 'rtf':
      // Rich text format with timestamps
      fullFilename = `${baseFilename}.txt`;
      
      try {
        // If the data is a string, try to parse it as JSON
        const jsonData = typeof data === 'string' ? JSON.parse(data) : data;
        content = createRichTextTranscript(jsonData);
        logger.info('Created rich text transcript with timestamps');
      } catch (error) {
        logger.error(`Failed to create rich text: ${error.message}`);
        content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
      }
      break;
      
    case 'docx':
      // Note: For proper DOCX support, you would need a library like 'docx'
      // Implementation has been improved to use the rich text format
      logger.warn('DOCX format not fully implemented, using rich text format instead');
      fullFilename = `${baseFilename}.txt`;
      
      try {
        // Try to use the rich text formatter for docx too
        const jsonData = typeof data === 'string' ? JSON.parse(data) : data;
        content = createRichTextTranscript(jsonData);
        logger.info('Created docx-like transcript with timestamps');
      } catch (error) {
        logger.error(`Failed to create docx: ${error.message}`);
        // Fall back to simple text
        if (typeof data === 'string') {
          content = data;
        } else if (data.text) {
          content = data.text;
        } else if (data.transcript) {
          content = data.transcript;
        } else {
          content = JSON.stringify(data);
        }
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

    if (format.toLowerCase() === 'vtt') {
      // Save a plain text version alongside the VTT
      const txtFilePath = path.join(outputPath, `${baseFilename}.txt`);
      const plainText = extractTextFromVtt(content);
      fs.writeFileSync(txtFilePath, plainText);
      logger.info(`Plain text transcript saved to ${txtFilePath}`);

      // Try to automatically combine with a Teams VTT file
      const combinedVttPath = autoCombineVtt(outputFilePath);
      if (combinedVttPath) {
        logger.info(`Auto-combined VTT file created at: ${combinedVttPath}`);
      }
    }
    
    return outputFilePath;
  } catch (error) {
    logger.error(`Failed to save transcription: ${error.message}`);
    throw error;
  }
}
