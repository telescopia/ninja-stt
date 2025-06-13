# PowerShell script to compress all audio files in the samples folder
# Compresses to mono 64kbps audio which is optimized for speech

# Use absolute paths to ensure correct folder locations
$rootDir = "C:\Dev\Ninjas - STT"
Set-Location $rootDir

# Create compressed folder if it doesn't exist
$samplesFolder = Join-Path $rootDir "samples"
$compressedFolder = Join-Path $samplesFolder "compressed"
if (-not (Test-Path $compressedFolder)) {
    New-Item -Path $compressedFolder -ItemType Directory -Force
}

# Get all audio files in the samples folder - using -LiteralPath for special characters
$audioFiles = Get-ChildItem -LiteralPath $samplesFolder -File | Where-Object { 
    $_.Extension -match "\.(mp3|m4a|wav|mp4|webm|ogg|flac)$" 
}

# Process count for status updates
$totalFiles = $audioFiles.Count
$processedFiles = 0

Write-Host "Found $totalFiles audio files to compress"

foreach ($file in $audioFiles) {
    $processedFiles++
    
    # Skip files that are already in the compressed folder
    if ($file.DirectoryName -like "*compressed*") {
        continue
    }
    
    $compressedFileName = $file.BaseName + "-compressed" + $file.Extension
    $outputPath = Join-Path $compressedFolder $compressedFileName
      Write-Host "[$processedFiles/$totalFiles] Compressing: $($file.Name) -> $compressedFileName" -ForegroundColor Cyan
    
    try {
        # Ensure the input file exists by checking directly with -LiteralPath
        $inputFilePath = $file.FullName
        
        if (-not (Test-Path -LiteralPath $inputFilePath)) {
            throw "Input file not found (using LiteralPath): $inputFilePath"
        }
        
        Write-Host "  Input file verified: $inputFilePath" -ForegroundColor DarkGray
          # Use double quotes to handle special characters in FFmpeg
        $quotedInputPath = "`"$inputFilePath`""
        $quotedOutputPath = "`"$outputPath`""        # Run ffmpeg to compress the file to mono 64kbps with 16kHz sample rate
        # Using direct execution with proper quoting
        $ffmpegCommand = "ffmpeg -i $quotedInputPath -ac 1 -ar 16000 -b:a 64k -y $quotedOutputPath"
        Write-Host "  Running: $ffmpegCommand" -ForegroundColor DarkGray
        Invoke-Expression $ffmpegCommand
        
        # Check if compression was successful by testing that output file exists and has content
        if (Test-Path -LiteralPath $outputPath) {
            $compressedFile = Get-Item -LiteralPath $outputPath
            if ($compressedFile.Length -gt 0) {
                $originalSize = [math]::Round(($file.Length / 1MB), 2)
                $compressedSize = [math]::Round(($compressedFile.Length / 1MB), 2)
                $reduction = [math]::Round((1 - ($compressedSize / $originalSize)) * 100, 1)
                
                Write-Host "  Compressed: $originalSize MB -> $compressedSize MB ($reduction% reduction)" -ForegroundColor Green
            } else {
                throw "Output file has zero length"
            }
        } else {
            throw "Output file not created"
        }
    } catch {
        Write-Host "  Failed to compress $($file.Name): $_" -ForegroundColor Red
    }
    
    Write-Host ""
}

Write-Host "Compression complete. Compressed files are in the $compressedFolder folder." -ForegroundColor Green
Write-Host "You can run the transcription on a compressed file with: npm start -- -f ""samples/compressed/FILENAME-compressed.mp3""" -ForegroundColor Yellow
