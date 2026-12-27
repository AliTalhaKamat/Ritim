@echo off
cd /d "%~dp0"
call npm.cmd ci --ignore-scripts --no-audit --no-fund || exit /b 1
curl.exe -fL https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe -o yt-dlp.exe.part || exit /b 1
powershell.exe -NoProfile -Command "if ((Get-FileHash -LiteralPath 'yt-dlp.exe.part').Hash -ne '4ECF269CF8D492DF9A1E5C8B52658A2B531BB18CB7739045229707FA3D8C76B6') { exit 1 }" || exit /b 1
move /Y yt-dlp.exe.part yt-dlp.exe
