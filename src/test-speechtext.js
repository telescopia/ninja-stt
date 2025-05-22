// Simple script to test the SpeechText.AI API key
import fetch from 'node-fetch';
import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

async function testApiKey() {
  const apiKey = process.env.SPEECHTEXT_API_KEY;
  
  if (!apiKey) {
    console.error('SPEECHTEXT_API_KEY is not set in environment variables');
    return;
  }
  
  console.log(`Testing SpeechText.AI API key: ${apiKey.substring(0, 5)}...${apiKey.substring(apiKey.length - 5)}`);
  console.log(`API key length: ${apiKey.length}`);
  
  try {    // Simple request to check if the API key is valid (try to get a file that doesn't exist)
    const url = new URL('https://api.speechtext.ai/results');
    url.searchParams.append('key', apiKey);
    url.searchParams.append('task', 'test-task-id');
    
    const response = await fetch(url.toString());
    
    console.log(`Status code: ${response.status}`);
    console.log(`Status text: ${response.statusText}`);
    
    // Log all headers
    console.log('Response headers:');
    for (const [key, value] of response.headers.entries()) {
      console.log(`${key}: ${value}`);
    }
    
    // Get the response body
    const body = await response.text();
    console.log('Response body:', body);
    
    if (response.ok) {
      console.log('API key seems to be working!');
    } else {
      console.log('API key validation failed!');
    }
  } catch (error) {
    console.error(`Error testing API key: ${error.message}`);
  }
}

testApiKey();
