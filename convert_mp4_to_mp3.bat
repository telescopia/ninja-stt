@echo off
cd /d "%~dp0samples"
set "found=0"
for %%f in (*.mp4) do (
  set "found=1"
  echo Converting: %%f
  ffmpeg -i "%%f" -vn -ar 44100 -ac 2 -b:a 192k "%%~nf.mp3"
)
if "%found%"=="0" echo No .mp4 files found in %cd%
pause
