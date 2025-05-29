# Speech-to-Text Transcription Tool

A Node.js script that uses various speech-to-text APIs to transcribe audio files.

## Features

- Transcribe MP3 (and other audio formats) using OpenAI's Whisper API
- Configurable output formats (JSON, TXT, VTT, RTF)
- Speaker diarization support (for appropriate services)
- VTT combining tool to merge transcription and speaker identification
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
  "outputFormat": "vtt"
```

3. **Run the transcription:**

```bash
npm start
```

## VTT Combiner Tool

The tool includes utilities to combine VTT files from different sources. This is particularly useful when you have:

- One VTT file with accurate transcription (e.g., from Whisper)
- Another VTT file with speaker identification (e.g., from Microsoft Teams)

### Automatic VTT Combining

The simplest way to use the VTT combiner is through the automatic process:

1. Place your MS Teams VTT files in the `teams_vtt` folder
2. Run your transcription with VTT output format
3. The tool will automatically find the best matching Teams VTT file and combine them

When a VTT file is generated, the system will:
- Look for matching VTT files in the `teams_vtt` folder
- Combine them automatically
- Save the result in `transcripts/combined` folder

You can also process all existing VTT files at once:

```bash
npm run combine-vtt
```

### Manual VTT Combining

If you need more control, you can also use the manual combiner:

```bash
node src/combine-vtt.js <transcript-vtt-file> <speaker-vtt-file> <output-file>
```

For example:

```bash
node src/combine-vtt.js ./transcripts/whisper_transcript.vtt ./teams_vtt/meeting_transcript.vtt ./transcripts/combined_transcript.vtt
```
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

### Batch Processing

To process multiple audio files in one go:

```bash
# Using the npm script
npm run batch

# Or directly with PowerShell
./batch-transcribe.ps1
```

The batch processor will:
1. Find all audio files in the `samples` folder
2. Check for matching VTT files in `teams_vtt` folder
3. Process each file that hasn't been transcribed yet
4. Automatically combine with speaker information when available

### VTT Combining

To combine existing VTT transcripts with speaker information:

```bash
npm run combine-vtt
```

This will search for VTT files in the `transcripts` folder and attempt to combine them with speaker information from matching files in the `teams_vtt` folder. Combined files are saved to `transcripts/combined/`.

### Planned Services
- Google Cloud Speech-to-Text
- Amazon Transcribe
- Microsoft Azure Speech Services

Implementations for these services will be added in future updates.
