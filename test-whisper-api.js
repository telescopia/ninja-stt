import fs from "fs";
import axios from "axios";
import FormData from "form-data";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

// Configuration
const API_KEY = process.env.OPENAI_API_KEY;
const AUDIO_FILE = process.argv[2] || "samples/compressed/sample-meeting-recording-compressed.mp3";

if (!API_KEY) {
    console.error("❌ OPENAI_API_KEY is not set in the environment. Set it in your .env file or shell before running this script.");
    process.exit(1);
}

console.log("🔧 OpenAI Whisper API Test Script");
console.log("==================================");
console.log(`📁 Audio file: ${AUDIO_FILE}`);
console.log(`🔑 API key: SET`);
console.log("");

async function testWhisperAPI() {
    let startTime = Date.now(); // Define startTime at function scope
    
    try {
        // Check if file exists
        const filePath = path.resolve(AUDIO_FILE);
        if (!fs.existsSync(filePath)) {
            throw new Error(`File not found: ${filePath}`);
        }

        // Get file stats
        const stats = fs.statSync(filePath);
        const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
        console.log(`📊 File size: ${fileSizeMB} MB`);
        
        if (stats.size > 25 * 1024 * 1024) {
            console.warn(`⚠️  WARNING: File is ${fileSizeMB} MB (OpenAI limit is 25 MB)`);
        }

        console.log("🚀 Starting upload to OpenAI Whisper API...");
        startTime = Date.now(); // Reset startTime for actual upload

        // Create form data
        const form = new FormData();
        form.append("file", fs.createReadStream(filePath));
        form.append("model", "whisper-1");
        form.append("response_format", "vtt");

        // Configure axios with longer timeout and better error handling
        const config = {
            headers: {
                ...form.getHeaders(),
                'Authorization': `Bearer ${API_KEY}`,
            },
            timeout: 300000, // 5 minutes timeout
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
        };

        console.log("📤 Uploading file...");

        // Make the request
        const response = await axios.post(
            "https://api.openai.com/v1/audio/transcriptions",
            form,
            config
        );

        const endTime = Date.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);

        console.log(`✅ SUCCESS! Transcription completed in ${duration} seconds`);
        console.log("📝 Transcription result:");
        console.log("========================");
        console.log(response.data);
        
        // Save result to file
        const outputFile = `test-transcription-${Date.now()}.vtt`;
        fs.writeFileSync(outputFile, response.data);
        console.log(`💾 Saved transcription to: ${outputFile}`);

    } catch (error) {
        const endTime = Date.now();
        const duration = ((endTime - startTime) / 1000).toFixed(2);
        
        console.error(`❌ FAILED after ${duration} seconds`);
        console.error("Error details:");
        
        if (error.response) {
            // API responded with error
            console.error(`Status: ${error.response.status}`);
            console.error(`Response:`, error.response.data);
        } else if (error.request) {
            // Network error
            console.error("Network Error:", error.message);
            console.error("Code:", error.code);
        } else {
            // Other error
            console.error("Error:", error.message);
        }
        
        // Additional debugging info
        console.error("\n🔍 Debug Information:");
        console.error(`- Node.js version: ${process.version}`);
        console.error(`- Platform: ${process.platform} ${process.arch}`);
        console.error(`- Error code: ${error.code}`);
        console.error(`- Error type: ${error.constructor.name}`);
    }
}

// Run the test
testWhisperAPI();
