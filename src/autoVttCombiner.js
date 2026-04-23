// autoVttCombiner.js - Automatically combine transcriptions with speaker information

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { combineVttFiles } from './vttCombiner.js';
import logger from './logger.js';

// Get the directory name in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEAMS_VTT_FOLDER = '../teams_vtt';
const TRANSCRIPTS_FOLDER = '../transcripts';
const COMBINED_FOLDER = '../transcripts/combined';

/**
 * Extract plain text from VTT content, preserving speaker names.
 * Only prints the speaker name when it changes from the previous line.
 */
function extractTextFromVtt(vttContent) {
  const lines = vttContent.split('\n');
  const result = [];
  let lastSpeaker = null;
  let currentTimestamp = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === 'WEBVTT') continue;

    const tsMatch = trimmed.match(/^(\d{2}:\d{2}(?::\d{2})?\.\d{3})\s*-->/);
    if (tsMatch) {
      currentTimestamp = tsMatch[1].replace(/\.\d{3}$/, '');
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
    }

    result.push(text);
  }

  return result.join('\n');
}

/**
 * Find the best matching Teams VTT file for a given transcript filename
 * 
 * @param {string} transcriptFilename - The name of the transcript file
 * @returns {string|null} - Path to the best matching Teams VTT file or null if none found
 */
function findMatchingTeamsVtt(transcriptFilename) {
  try {
    // If teams_vtt folder doesn't exist, return null
    const teamsVttPath = path.resolve(__dirname, TEAMS_VTT_FOLDER);
    if (!fs.existsSync(teamsVttPath)) {
      logger.warn(`Teams VTT folder not found: ${teamsVttPath}`);
      return null;
    }
    
    // Get all VTT files in the teams_vtt folder
    const teamsFiles = fs.readdirSync(teamsVttPath)
      .filter(file => file.toLowerCase().endsWith('.vtt'));
    
    if (teamsFiles.length === 0) {
      logger.info('No VTT files found in Teams VTT folder');
      return null;
    }
    
    // Extract base name from the transcript filename (without extension)
    const baseName = path.basename(transcriptFilename, path.extname(transcriptFilename));
    
    // First try: direct match with the same base name
    const exactMatch = teamsFiles.find(file => {
      const fileBaseName = path.basename(file, path.extname(file));
      return fileBaseName.toLowerCase() === baseName.toLowerCase();
    });
    
    if (exactMatch) {
      logger.info(`Found exact matching Teams VTT file: ${exactMatch}`);
      return path.join(teamsVttPath, exactMatch);
    }
    
    // Second try: most recent file if we have only one
    if (teamsFiles.length === 1) {
      logger.info(`Using the only available Teams VTT file: ${teamsFiles[0]}`);
      return path.join(teamsVttPath, teamsFiles[0]);
    }
    
    // Third try: most recently modified file
    const fileStats = teamsFiles.map(file => ({
      file,
      mtime: fs.statSync(path.join(teamsVttPath, file)).mtime.getTime()
    }));
    
    // Sort by modification time, most recent first
    fileStats.sort((a, b) => b.mtime - a.mtime);
    
    logger.info(`Using most recent Teams VTT file: ${fileStats[0].file}`);
    return path.join(teamsVttPath, fileStats[0].file);
  } catch (error) {
    logger.error(`Error finding matching Teams VTT file: ${error.message}`);
    return null;
  }
}

/**
 * Try to automatically combine a transcription VTT with a Teams VTT file
 * 
 * @param {string} transcriptPath - Path to the transcript VTT file
 * @returns {string|null} - Path to the combined VTT file or null if combining failed
 */
function autoCombineVtt(transcriptPath) {
  try {
    // Only process VTT files
    if (!transcriptPath.toLowerCase().endsWith('.vtt')) {
      logger.debug(`Not a VTT file, skipping auto-combine: ${transcriptPath}`);
      return null;
    }
    
    logger.info(`Attempting to auto-combine VTT file: ${transcriptPath}`);
    
    // Find matching Teams VTT file
    const teamsVttPath = findMatchingTeamsVtt(transcriptPath);
    
    if (!teamsVttPath) {
      logger.info('No matching Teams VTT file found for auto-combining');
      return null;
    }
    
    // Ensure the combined folder exists
    const combinedFolder = path.resolve(__dirname, COMBINED_FOLDER);
    if (!fs.existsSync(combinedFolder)) {
      fs.mkdirSync(combinedFolder, { recursive: true });
    }
    
    // Create path for the combined output
    const baseName = path.basename(transcriptPath, path.extname(transcriptPath));
    const combinedPath = path.join(combinedFolder, `${baseName}_combined.vtt`);
    
    // Combine the VTT files
    const success = combineVttFiles(transcriptPath, teamsVttPath, combinedPath);
    
    if (success) {
      logger.info(`Successfully auto-combined VTT files. Output: ${combinedPath}`);

      const txtPath = path.join(combinedFolder, `${baseName}_combined.txt`);
      const vttContent = fs.readFileSync(combinedPath, 'utf8');
      fs.writeFileSync(txtPath, extractTextFromVtt(vttContent));
      logger.info(`Plain text combined transcript saved to ${txtPath}`);

      return combinedPath;
    } else {
      logger.warn('Failed to auto-combine VTT files');
      return null;
    }  } catch (error) {
    logger.error(`Error in auto-combine process: ${error.message}`);
    return null;
  }
}

export default autoCombineVtt;
