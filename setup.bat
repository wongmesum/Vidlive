@echo off
title Tubelive v4.1.0 - Setup
color 0A
echo.
echo ========================================
echo   Tubelive v4.1.0 - Setup
echo   YouTube Live Stream Manager
echo ========================================
echo.

:: Step 1: Check Node.js
echo [1/4] Checking Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js not found!
    echo.
    echo Please install Node.js from: https://nodejs.org
    echo Or run install-windows.bat for automatic installation
    echo.
    pause
    exit /b 1
)

echo [OK] Node.js found:
node --version
echo.

:: Step 2: Check npm
echo [2/4] Checking npm...
npm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] npm not found!
    echo npm should come with Node.js installation
    echo.
    pause
    exit /b 1
)

echo [OK] npm found:
npm --version
echo.

:: Step 3: Check FFmpeg (optional but recommended)
echo [3/4] Checking FFmpeg...
ffmpeg -version >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] FFmpeg found
) else (
    echo [WARNING] FFmpeg not found in PATH
    echo FFmpeg is required for streaming functionality
    echo.
    echo Options:
    echo   1. Run install-windows.bat for automatic installation
    echo   2. Download from: https://ffmpeg.org/download.html
    echo   3. Configure FFmpeg path in app Settings later
    echo.
    echo Continuing with npm install...
)
echo.

:: Step 4: Install npm dependencies
echo [4/4] Installing npm dependencies...
echo This may take a few minutes...
echo.
call npm install
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] npm install failed!
    echo.
    echo Troubleshooting:
    echo   - Check your internet connection
    echo   - Try running as Administrator
    echo   - Delete node_modules folder and try again
    echo   - Check npm logs for details
    echo.
    pause
    exit /b 1
)

echo.
echo [OK] Dependencies installed successfully!
echo.

:: Verification
echo ========================================
echo   Verifying Installation
echo ========================================
echo.
node --version >nul 2>&1 && echo [OK] Node.js  : OK || echo [!!] Node.js  : FAILED
npm --version >nul 2>&1  && echo [OK] npm      : OK || echo [!!] npm      : FAILED
ffmpeg -version >nul 2>&1 && echo [OK] FFmpeg   : OK || echo [!!] FFmpeg   : Not in PATH (configure in Settings)
if exist "node_modules" (
    echo [OK] node_modules : OK
) else (
    echo [!!] node_modules : MISSING
)
if exist "node_modules\electron" (
    echo [OK] Electron    : OK
) else (
    echo [!!] Electron    : MISSING
)

echo.
echo ========================================
echo   Setup Complete!
echo ========================================
echo.
echo Next steps:
echo   1. Run the app    : run.bat  (or npm start)
echo   2. Build installer: npm run build
echo.
echo If FFmpeg is not found, you can:
echo   - Set FFmpeg path in app Settings
echo   - Run install-windows.bat for auto-install
echo.
pause

@REM Made with Bob
