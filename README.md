# Speech-to-Text Transcription Tool

A Node.js script that uses various speech-to-text APIs to transcribe audio files.

## Features

- Transcribe MP3 (and other audio formats) using OpenAI's Whisper API
- Configurable output formats (JSON, TXT)
- Detailed logging
- Error handling and reporting
- Environment-based configuration

## Setup

1. **Install dependencies:**

```bash
npm install
```

2. **Create a `.env` file:**

Copy the content of `.env.example` to a new `.env` file and add your API keys:

```
OPENAI_API_KEY=your_openai_api_key_here
SPEECHTEXT_API_KEY=your_speechtext_api_key_here
```

3. **Create an audio samples directory:**

```bash
mkdir -p samples
```

4. **Configure the settings:**

Update the `settings.json` file with your preferred configuration.

## Usage

1. **Place an audio file in the samples directory**

2. **Update the `settings.json` file to point to your audio file:**

```json
{
  "audioFilePath": "./samples/your-audio-file.mp3",
  "outputFormat": "json"
}
```

3. **Run the transcription script:**

```bash
npm start
```

4. **Check the output:**

The transcription will be saved in the `transcripts` directory.

## Configuration Options

The `settings.json` file supports the following options:

- `audioFilePath`: Path to the audio file to transcribe
- `outputPath`: Directory to save transcripts (default: `./transcripts/`)
- `outputFormat`: Output format (`json`, `txt`, `rtf`, or `docx`)
- `serviceProvider`: Which API to use (`openai`, `speechtext`, or `anthropic`)

### OpenAI Whisper API Settings
- `openai`:
  - `model`: Model to use (e.g., `whisper-1`)
  - `language`: Language code (e.g., `en`, `ru`)
  - `responseFormat`: Format of API response (`verbose_json`, `json`, `text`, etc.)

### SpeechText.AI API Settings
- `speechtext`:
  - `language`: Language code (e.g., `en`, `ru`)
  - `enableSpeakerDiarization`: Set to `true` to identify different speakers (default: `true`)
  - `enableWordDetails`: Set to `true` to get timing for individual words (default: `true`)
  - `enableAutoDetectLanguage`: Set to `true` to auto-detect language (default: `false`)

## Available Services

This tool currently supports the following speech-to-text services:

- **OpenAI Whisper API**: High-quality transcription with good multilingual support
- **SpeechText.AI API**: Speaker diarization and detailed word-level timing

### Planned Services
- Google Cloud Speech-to-Text
- Amazon Transcribe
- Microsoft Azure Speech Services

Implementations for these services will be added in future updates.
