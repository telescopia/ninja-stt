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

# Get all audio files in the samples folder
$audioFiles = Get-ChildItem -Path $samplesFolder -File | Where-Object { 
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
    
    # Run ffmpeg to compress the file to mono 64kbps
    ffmpeg -i $file.FullName -ac 1 -b:a 64k -y $outputPath
    
    # Check if compression was successful
    if (Test-Path $outputPath) {
        $originalSize = [math]::Round(($file.Length / 1MB), 2)
        $compressedSize = [math]::Round(((Get-Item $outputPath).Length / 1MB), 2)
        $reduction = [math]::Round((1 - ($compressedSize / $originalSize)) * 100, 1)
        
        Write-Host "Compressed: $originalSize MB -> $compressedSize MB ($reduction% reduction)" -ForegroundColor Green
    } else {
        Write-Host "Failed to compress $($file.Name)" -ForegroundColor Red
    }
    
    Write-Host ""
}

Write-Host "Compression complete. Compressed files are in the $compressedFolder folder." -ForegroundColor Green
Write-Host "You can run the transcription on a compressed file with: npm start -- -f ""samples/compressed/FILENAME-compressed.mp3""" -ForegroundColor Yellow
