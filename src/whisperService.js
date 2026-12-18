// whisperService.js - OpenAI Whisper API integration for speech-to-text

import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';
import axios from 'axios';
import FormData from 'form-data';
import logger from './logger.js';
import config from './config.js';

const CHUNK_DURATION_SEC = 600; // 10 minutes
const MAX_RETRIES = 3;
const RETRYABLE_STATUSES = [500, 502, 503, 429];

/**
 * Get audio file duration in seconds using ffprobe
 */
function getAudioDuration(filePath) {
  try {
    const output = execSync(
      `ffprobe -v error -show_entries format=duration -of csv=p=0 "${filePath}"`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    ).trim();
    return parseFloat(output);
  } catch (error) {
    logger.warn(`Could not determine audio duration via ffprobe: ${error.message}`);
    return null;
  }
}

/**
 * Split an audio file into chunks using ffmpeg.
 * Returns an array of chunk file paths and the temp directory.
 */
function splitAudioIntoChunks(filePath, chunkDuration) {
  const ext = path.extname(filePath);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stt-chunks-'));
  const chunkPattern = path.join(tempDir, `chunk_%03d${ext}`);

  logger.info(`Splitting audio into ${chunkDuration}s chunks...`);

  execSync(
    `ffmpeg -i "${filePath}" -f segment -segment_time ${chunkDuration} -c copy -v error "${chunkPattern}"`,
    { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
  );

  const chunks = fs.readdirSync(tempDir)
    .filter(f => f.startsWith('chunk_'))
    .sort()
    .map(f => path.join(tempDir, f));

  logger.info(`Created ${chunks.length} chunks`);
  return { chunks, tempDir };
}

/**
 * Add a time offset (in seconds) to all VTT timestamps in the content.
 */
function offsetVttTimestamps(vttContent, offsetSeconds) {
  if (offsetSeconds === 0) return vttContent;

  return vttContent.replace(
    /(\d{2}):(\d{2}):(\d{2})\.(\d{3})/g,
    (match, h, m, s, ms) => {
      const totalMs =
        (parseInt(h) * 3600 + parseInt(m) * 60 + parseInt(s)) * 1000 +
        parseInt(ms) +
        offsetSeconds * 1000;
      const newH = Math.floor(totalMs / 3600000);
      const newM = Math.floor((totalMs % 3600000) / 60000);
      const newS = Math.floor((totalMs % 60000) / 1000);
      const newMs = totalMs % 1000;
      return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}:${String(newS).padStart(2, '0')}.${String(newMs).padStart(3, '0')}`;
    }
  );
}

/**
 * Merge multiple VTT strings into one, applying time offsets per chunk.
 */
function mergeVttChunks(vttChunks, chunkDuration) {
  let merged = 'WEBVTT\n\n';

  vttChunks.forEach((vtt, index) => {
    const offset = index * chunkDuration;
    const offsetted = offsetVttTimestamps(vtt, offset);
    const content = offsetted.replace(/^WEBVTT\s*\n\n?/, '').trim();
    if (content) {
      merged += content + '\n\n';
    }
  });

  return merged;
}

/**
 * Clean up temporary chunk files and directory.
 */
function cleanupChunks(tempDir) {
  try {
    fs.readdirSync(tempDir).forEach(f => fs.unlinkSync(path.join(tempDir, f)));
    fs.rmdirSync(tempDir);
    logger.debug('Cleaned up temporary chunk files');
  } catch (error) {
    logger.warn(`Failed to clean up temp directory ${tempDir}: ${error.message}`);
  }
}

/**
 * Transcribe a single audio file (or chunk) with retry logic.
 */
async function transcribeSingleFile(audioFilePath, options, apiKey, label = '') {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const tag = label ? `[${label}] ` : '';
      logger.info(`${tag}Uploading to OpenAI Whisper API...${attempt > 1 ? ` (attempt ${attempt}/${MAX_RETRIES})` : ''}`);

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

      const response = await axios.post(config.openai.apiEndpoint, formData, {
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          ...formData.getHeaders()
        },
        timeout: 300000,
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });

      logger.info(`${tag}Transcription completed successfully`);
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

      const isRetryable = RETRYABLE_STATUSES.includes(status) ||
        error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.code === 'ECONNABORTED';

      if (isRetryable && attempt < MAX_RETRIES) {
        const waitSec = attempt * 15;
        logger.info(`Retryable error, waiting ${waitSec}s before attempt ${attempt + 1}/${MAX_RETRIES}...`);
        await new Promise(resolve => setTimeout(resolve, waitSec * 1000));
      } else {
        throw error;
      }
    }
  }
}

/**
 * Transcribe an audio file using OpenAI's Whisper API.
 * Automatically splits files longer than 10 minutes into chunks.
 */
export async function transcribeAudio(audioFilePath, options = {}) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set in environment variables');
  }
  if (!fs.existsSync(audioFilePath)) {
    throw new Error(`Audio file not found at path: ${audioFilePath}`);
  }

  const responseFormat = options.responseFormat || config.openai.responseFormat;
  const duration = getAudioDuration(audioFilePath);

  if (duration && duration > CHUNK_DURATION_SEC && responseFormat === 'vtt') {
    logger.info(`Audio is ${Math.round(duration / 60)} minutes — splitting into ${CHUNK_DURATION_SEC / 60}-minute chunks`);

    const { chunks, tempDir } = splitAudioIntoChunks(audioFilePath, CHUNK_DURATION_SEC);

    try {
      const vttChunks = [];
      for (let i = 0; i < chunks.length; i++) {
        const chunkResult = await transcribeSingleFile(
          chunks[i], options, apiKey,
          `Chunk ${i + 1}/${chunks.length}`
        );
        vttChunks.push(chunkResult);
      }

      const merged = mergeVttChunks(vttChunks, CHUNK_DURATION_SEC);
      logger.info(`Merged ${vttChunks.length} chunks into final VTT`);
      return merged;
    } finally {
      cleanupChunks(tempDir);
    }
  }

  logger.info(`Starting transcription of file: ${audioFilePath}`);
  return transcribeSingleFile(audioFilePath, options, apiKey);
}
