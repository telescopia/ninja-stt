@echo off
for %%f in (*.mp4) do (
  ffmpeg -i "%%f" -vn -ar 44100 -ac 2 -b:a 192k "%%~nf.mp3"
)
