@echo off
title AuraTask PWA Server
echo ===================================================
echo   AuraTask - Purple Productivity Journal Server
echo ===================================================
echo.
echo Starting local web server on port 3000...
echo Opening http://localhost:3000 in your browser...
echo.
cd /d "%~dp0.."
start http://localhost:3000
node server/server.js
pause
