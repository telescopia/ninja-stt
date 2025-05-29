// logger.js - Simple logging utility

import fs from 'fs';
import path from 'path';
import config from './config.js';

// Ensure log directory exists
const logDir = config.logging.logPath;
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Log levels and their numeric values
const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  verbose: 3,
  debug: 4
};

// Get the configured log level
const configuredLevel = config.logging.logLevel || 'info';
const CURRENT_LEVEL = LOG_LEVELS[configuredLevel];

// Store custom log file name
let customLogFileName = null;

// Generate timestamp for log entries
function getTimestamp() {
  return new Date().toISOString();
}

// Format the log message
function formatMessage(level, message) {
  return `[${getTimestamp()}] [${level.toUpperCase()}] ${message}`;
}

// Write to log file
function writeToLogFile(message) {
  let logFile;
  
  if (customLogFileName) {
    // Use custom log file name if set
    logFile = path.join(logDir, customLogFileName);
  } else {
    // Fall back to daily log file
    const today = new Date().toISOString().split('T')[0];
    logFile = path.join(logDir, `${today}.log`);
  }
  
  fs.appendFileSync(logFile, message + '\n');
}

// Log method handler
function log(level, message, data = null) {
  // Check if this log level should be processed
  if (LOG_LEVELS[level] <= CURRENT_LEVEL) {
    // Format data if present
    let fullMessage = message;
    if (data) {
      if (typeof data === 'object') {
        fullMessage += ` ${JSON.stringify(data, null, 2)}`;
      } else {
        fullMessage += ` ${data}`;
      }
    }
    
    // Format and output the message
    const formattedMessage = formatMessage(level, fullMessage);
    console.log(formattedMessage);
    writeToLogFile(formattedMessage);
  }
}

// Logger methods
export default {
  error: (message, data = null) => log('error', message, data),
  warn: (message, data = null) => log('warn', message, data),
  info: (message, data = null) => log('info', message, data),
  verbose: (message, data = null) => log('verbose', message, data),
  debug: (message, data = null) => log('debug', message, data),
  
  // Set custom log file name for this run
  setLogFileName: (fileName) => {
    customLogFileName = fileName;
  },
  
  // Reset to default daily logging
  resetLogFileName: () => {
    customLogFileName = null;
  }
};
