// config.js - Configuration settings for the speech-to-text service

export default {  // Audio file path to transcribe (update this or override via settings.json)
  audioFilePath: './samples/audio-sample.mp3',
  // Output settings
  outputPath: './transcripts/',
  outputFormat: 'json', // Options: 'json', 'docx', 'txt', 'rtf', 'vtt'
  
  // Service provider to use for speech-to-text ('openai', 'anthropic', or 'speechtext')
  serviceProvider: 'openai',
  
  // OpenAI API settings
  openai: {
    apiEndpoint: 'https://api.openai.com/v1/audio/transcriptions',
    model: 'whisper-1', // or other available models
    responseFormat: 'verbose_json', // Options: json, text, srt, verbose_json, or vtt
    language: 'en', // Optional: specify a language (ISO-639-1 format)
    prompt: '', // Optional: provide context to help transcribe
    temperature: 0, // Control randomness in the output (0-1)
  },  // SpeechText.AI API settings
  speechtext: {
    uploadEndpoint: 'https://api.speechtext.ai/recognize',  // Endpoint for uploading audio
    statusEndpoint: 'https://api.speechtext.ai/results',    // Endpoint for checking status and getting results
    resultEndpoint: 'https://api.speechtext.ai/results',    // Same endpoint for checking status and getting results
    language: 'en-US', // BCP-47 language tag (e.g., 'en-US', 'ru-RU', etc.)
    enableSpeakerDiarization: true, // Identify different speakers in the audio (maps to 'diarization' parameter)
    enableWordDetails: true, // Include timing for individual words (word_time_offsets are included by default)
    punctuation: true, // Add punctuation to transcription results
    pollingInterval: 5000, // How often to check for completion (milliseconds)
    maxPolls: 60, // Maximum number of times to check for completion
  },
  
  // Logging settings
  logging: {
    logPath: './logs/',
    logLevel: 'info', // Options: 'error', 'warn', 'info', 'verbose', 'debug'
  }
};
