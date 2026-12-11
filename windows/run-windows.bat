@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js LTS from https://nodejs.org first. & pause & exit /b 1)
if not exist node_modules call npm install --no-audit --no-fund
call npm start
