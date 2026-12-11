@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title Copyit for Windows - build
set "LOG=%~dp0build-log.txt"
echo Copyit build started %DATE% %TIME% > "%LOG%"

echo.
echo ===== Copyit for Windows build =====
echo Log file: %LOG%
echo.

REM ---- 1. Node.js check ----
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Install the LTS version from https://nodejs.org then run this file again.
  goto :fail
)
for /f "delims=" %%v in ('node -v') do set "NODEV=%%v"
echo Node.js !NODEV!
for /f "tokens=1 delims=." %%m in ("!NODEV:~1!") do set "NODEMAJOR=%%m"
if !NODEMAJOR! LSS 18 (
  echo [ERROR] Node.js 18 or newer is needed. You have !NODEV!. Install the LTS version from https://nodejs.org
  goto :fail
)

REM ---- 2. Settings that stop common Windows build errors ----
set "CSC_IDENTITY_AUTO_DISCOVERY=false"
set "ELECTRON_BUILDER_CACHE=%~dp0.cache\electron-builder"
set "ELECTRON_CACHE=%~dp0.cache\electron"
if not exist "%~dp0.cache" mkdir "%~dp0.cache"

REM ---- 3. Store identity (only needed for the Store .appx) ----
set "HAVE_ID=1"
if "%APPX_IDENTITY_NAME%"=="" set "HAVE_ID=0"
if "%APPX_PUBLISHER%"=="" set "HAVE_ID=0"
if "%APPX_PUBLISHER_NAME%"=="" set "HAVE_ID=0"
if "!HAVE_ID!"=="0" (
  echo [NOTE] Store identity not set. The .appx will be built for TESTING only and cannot be uploaded to the Store.
  echo        To build the real Store file, set these first, in the same window, then run this file again:
  echo          set APPX_IDENTITY_NAME=12345Publisher.Copyit
  echo          set APPX_PUBLISHER=CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
  echo          set APPX_PUBLISHER_NAME=Your Name
  echo        ^(copy the 3 values from Partner Center, Product identity page^)
  echo.
)

REM ---- 4. Install packages ----
echo [1/4] Installing packages ^(first time takes a few minutes^)...
call npm install --no-audit --no-fund >> "%LOG%" 2>&1
if errorlevel 1 (
  echo [ERROR] npm install failed. Check your internet connection, then see %LOG%
  goto :fail
)

REM ---- 5. Self test ----
echo [2/4] Running self test...
call npm test >> "%LOG%" 2>&1
if errorlevel 1 (
  echo [ERROR] Self test failed. See %LOG%
  goto :fail
)
echo       passed

REM ---- 6. Installer + portable exe (works without Store identity) ----
echo [3/4] Building installer and portable exe...
call npx electron-builder --config electron-builder.config.js --win nsis portable --x64 >> "%LOG%" 2>&1
if errorlevel 1 (
  echo       first try failed, retrying without icon editing ^(avoids the Windows symlink error^)...
  call npx electron-builder --config electron-builder.config.js --win nsis portable --x64 -c.win.signAndEditExecutable=false >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo [ERROR] Installer build failed. See %LOG%
    echo         Tip: turn on Windows Developer Mode ^(Settings - System - For developers^) or run this file as Administrator, then try again.
    goto :fail
  )
)

REM ---- 7. Microsoft Store package ----
echo [4/4] Building Microsoft Store package ^(.appx^)...
call npx electron-builder --config electron-builder.config.js --win appx --x64 --arm64 >> "%LOG%" 2>&1
if errorlevel 1 (
  call npx electron-builder --config electron-builder.config.js --win appx --x64 --arm64 -c.win.signAndEditExecutable=false >> "%LOG%" 2>&1
  if errorlevel 1 (
    echo [ERROR] Store package build failed. See %LOG%
    echo         The installer was built fine and is in the dist folder.
    goto :fail
  )
)

echo.
echo ===== DONE =====
echo Files are in: %~dp0dist
dir /b "%~dp0dist\*.exe" "%~dp0dist\*.appx" 2>nul
if "!HAVE_ID!"=="0" echo ^(The .appx is a test build. Set the Store identity values and run again for the upload version.^)
start "" "%~dp0dist"
echo.
pause
exit /b 0

:fail
echo.
echo Build stopped. Send the file build-log.txt if you need help.
echo.
pause
exit /b 1
