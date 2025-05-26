// combine-vtt.js - Command line utility to combine VTT files
// Usage: node combine-vtt.js <transcript-vtt-file> <speaker-vtt-file> <output-file>

import { combineVttFiles } from './vttCombiner.js';
import path from 'path';
import logger from './logger.js';

// Get command line arguments
const args = process.argv.slice(2);

if (args.length < 3) {
  console.log('Usage: node combine-vtt.js <transcript-vtt-file> <speaker-vtt-file> <output-file>');
  process.exit(1);
}

const [transcriptFile, speakerFile, outputFile] = args;

// Resolve paths
const transcriptPath = path.resolve(transcriptFile);
const speakerPath = path.resolve(speakerFile);
const outputPath = path.resolve(outputFile);

console.log(`Combining VTT files:`);
console.log(`- Transcript VTT: ${transcriptPath}`);
console.log(`- Speaker VTT:    ${speakerPath}`);
console.log(`- Output:         ${outputPath}`);

// Combine the files
const success = combineVttFiles(transcriptPath, speakerPath, outputPath);

if (success) {
  console.log(`✅ Successfully created combined VTT file: ${outputPath}`);
} else {
  console.error(`❌ Failed to combine VTT files. Check logs for details.`);
  process.exit(1);
}
