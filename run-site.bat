@echo off
setlocal
cd /d "%~dp0"
start "What Should I Do - Local Server" py -m http.server 8010 --bind 127.0.0.1
powershell -NoProfile -Command "Start-Sleep -Seconds 2"
start "" "http://127.0.0.1:8010/"
