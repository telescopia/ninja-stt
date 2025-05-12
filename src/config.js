// config.js - Configuration settings for the speech-to-text service

export default {
  // Audio file path to transcribe (update this or override via settings.json)
  audioFilePath: './samples/audio-sample.mp3',
    // Output settings
  outputPath: './transcripts/',
  outputFormat: 'json', // Options: 'json', 'docx', 'txt', 'rtf'
  
  // OpenAI API settings
  openai: {
    apiEndpoint: 'https://api.openai.com/v1/audio/transcriptions',
    model: 'whisper-1', // or other available models
    responseFormat: 'verbose_json', // Options: json, text, srt, verbose_json, or vtt
    language: 'en', // Optional: specify a language (ISO-639-1 format)
    prompt: '', // Optional: provide context to help transcribe
    temperature: 0, // Control randomness in the output (0-1)
  },
  
  // Logging settings
  logging: {
    logPath: './logs/',
    logLevel: 'info', // Options: 'error', 'warn', 'info', 'verbose', 'debug'
  }
};
