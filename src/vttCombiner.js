// vttCombiner.js - Combine VTT files from different sources

import fs from 'fs';
import path from 'path';
import logger from './logger.js';

/**
 * Parse a VTT timestamp string to seconds
 * 
 * @param {string} timestamp - VTT timestamp (HH:MM:SS.mmm)
 * @returns {number} - Time in seconds
 */
function parseTimestamp(timestamp) {
  // Check format and adjust pattern
  let pattern;
  if (timestamp.includes(':')) {
    const colonCount = (timestamp.match(/:/g) || []).length;
    if (colonCount === 1) {
      // MM:SS.mmm format
      pattern = /^(\d{2}):(\d{2})\.(\d{3})$/;
      const match = timestamp.match(pattern);
      if (match) {
        const [_, minutes, seconds, milliseconds] = match;
        return parseInt(minutes) * 60 + parseInt(seconds) + parseInt(milliseconds) / 1000;
      }
    } else {
      // HH:MM:SS.mmm format
      pattern = /^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/;
      const match = timestamp.match(pattern);
      if (match) {
        const [_, hours, minutes, seconds, milliseconds] = match;
        return parseInt(hours) * 3600 + parseInt(minutes) * 60 + parseInt(seconds) + parseInt(milliseconds) / 1000;
      }
    }
  }
  
  logger.warn(`Invalid timestamp format: ${timestamp}`);
  return 0;
}

/**
 * Read and parse a VTT file
 * 
 * @param {string} filePath - Path to the VTT file
 * @returns {Array} - Parsed VTT data with timestamps and text
 */
function parseVttFile(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf-8').split('\n');
    
    const parsed = [];
    let currentBlock = {};
    let inBlock = false;
    
    for (const line of content) {
      const trimmedLine = line.trim();
      
      // Skip empty lines and WEBVTT header
      if (!trimmedLine || trimmedLine === 'WEBVTT') continue;
      
      // Check for timestamp line
      const timestampMatch = trimmedLine.match(/^(\d{2}:\d{2}(?::\d{2})?\.\d{3})\s*-->\s*(\d{2}:\d{2}(?::\d{2})?\.\d{3})/);
      if (timestampMatch) {
        // If we were in a block, save the previous one
        if (inBlock && currentBlock.text) {
          parsed.push(currentBlock);
        }
        
        // Start a new block
        currentBlock = {
          startTime: parseTimestamp(timestampMatch[1]),
          endTime: parseTimestamp(timestampMatch[2]),
          startTimecode: timestampMatch[1],
          endTimecode: timestampMatch[2],
          text: '',
          speaker: null
        };
        inBlock = true;
      } 
      // Check for speaker identification
      else if (inBlock && trimmedLine.includes('<v ')) {
        const speakerMatch = trimmedLine.match(/<v\s+([^>]+)>(.+)/);
        if (speakerMatch) {
          currentBlock.speaker = speakerMatch[1];
          currentBlock.text += speakerMatch[2].trim();
        } else {
          currentBlock.text += trimmedLine;
        }
      }
      // Otherwise, it's transcript text
      else if (inBlock) {
        currentBlock.text += (currentBlock.text ? ' ' : '') + trimmedLine;
      }
    }
    
    // Don't forget to add the last block
    if (inBlock && currentBlock.text) {
      parsed.push(currentBlock);
    }
    
    return parsed;
  } catch (error) {
    logger.error(`Failed to parse VTT file (${filePath}): ${error.message}`);
    return [];
  }
}

/**
 * Find the speaker active at a given time by checking speaker segment ranges.
 * Falls back to the nearest speaker segment if no exact match.
 */
function findSpeakerAtTime(speakerData, time) {
  for (const segment of speakerData) {
    if (time >= segment.startTime && time <= segment.endTime) {
      return segment.speaker;
    }
  }

  let closest = null;
  let minDistance = Infinity;
  for (const segment of speakerData) {
    const dist = Math.min(
      Math.abs(time - segment.startTime),
      Math.abs(time - segment.endTime)
    );
    if (dist < minDistance) {
      minDistance = dist;
      closest = segment.speaker;
    }
  }
  return closest;
}

/**
 * Combine two VTT files, using transcript from one and speaker information from the other.
 * Each transcript segment is independently matched to a speaker using the segment's
 * end time, which avoids misattribution at speaker boundaries.
 * 
 * @param {string} transcriptVttPath - Path to VTT file with accurate transcription
 * @param {string} speakerVttPath - Path to VTT file with speaker identification
 * @param {string} outputVttPath - Path to save the combined VTT file
 * @returns {boolean} - Success status
 */
export function combineVttFiles(transcriptVttPath, speakerVttPath, outputVttPath) {
  try {
    const transcriptData = parseVttFile(transcriptVttPath);
    const speakerData = parseVttFile(speakerVttPath);
    
    if (!transcriptData.length || !speakerData.length) {
      logger.error('One or both VTT files could not be parsed');
      return false;
    }
    
    logger.info(`Found ${transcriptData.length} segments in transcript VTT and ${speakerData.length} segments in speaker VTT`);
    
    const combined = [];

    for (const transcript of transcriptData) {
      const speaker = findSpeakerAtTime(speakerData, transcript.endTime) || 'Unknown';

      combined.push({
        startTimecode: transcript.startTimecode,
        endTimecode: transcript.endTimecode,
        speaker,
        text: transcript.text
      });
    }
    
    // Write the combined VTT file
    let outputContent = 'WEBVTT\n\n';
    
    combined.forEach(segment => {
      outputContent += `${segment.startTimecode} --> ${segment.endTimecode}\n`;
      outputContent += `<v ${segment.speaker}>${segment.text}</v>\n\n`;
    });
    
    fs.writeFileSync(outputVttPath, outputContent);
    logger.info(`Combined VTT file saved to ${outputVttPath}`);
    
    return true;
  } catch (error) {
    logger.error(`Failed to combine VTT files: ${error.message}`);
    return false;
  }
}
