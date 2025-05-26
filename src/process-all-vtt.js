// process-all-vtt.js - Process all existing VTT files in the transcripts folder

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import autoCombineVtt from './autoVttCombiner.js';
import logger from './logger.js';

// Get the directory name in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Path to the transcripts folder
const TRANSCRIPTS_FOLDER = '../transcripts';

/**
 * Process all VTT files in the transcripts folder
 */
async function processAllVttFiles() {
  try {
    console.log('Looking for VTT files to process...');
    
    const transcriptsPath = path.resolve(__dirname, TRANSCRIPTS_FOLDER);
    
    if (!fs.existsSync(transcriptsPath)) {
      console.error(`Transcripts folder not found: ${transcriptsPath}`);
      return;
    }
    
    // Get all VTT files in the transcripts folder
    const vttFiles = fs.readdirSync(transcriptsPath)
      .filter(file => file.toLowerCase().endsWith('.vtt'))
      .map(file => path.join(transcriptsPath, file));
    
    if (vttFiles.length === 0) {
      console.log('No VTT files found in the transcripts folder');
      return;
    }
    
    console.log(`Found ${vttFiles.length} VTT file(s) to process`);
    
    // Process each VTT file
    for (const vttFile of vttFiles) {
      console.log(`Processing: ${path.basename(vttFile)}`);
      const combinedPath = autoCombineVtt(vttFile);
      
      if (combinedPath) {
        console.log(`✅ Successfully created combined VTT: ${path.basename(combinedPath)}`);
      } else {
        console.log(`❌ Failed to create combined VTT for: ${path.basename(vttFile)}`);
      }
    }
    
    console.log('Finished processing all VTT files');
  } catch (error) {
    console.error(`Error processing VTT files: ${error.message}`);
  }
}

// Run the main function
processAllVttFiles();
