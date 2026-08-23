@echo off
title Tubelive v4.1.0
color 0B
echo.
echo ========================================
echo   Tubelive v4.1.0
echo   YouTube Live Stream Manager
echo ========================================
echo.

:: Check if node_modules exists
if not exist "node_modules" (
    echo [ERROR] Dependencies not installed!
    echo.
    echo Please run setup.bat first to install dependencies:
    echo   setup.bat
    echo.
    echo Or install manually:
    echo   npm install
    echo.
    pause
    exit /b 1
)

:: Check if Electron is installed
if not exist "node_modules\electron" (
    echo [ERROR] Electron not found!
    echo.
    echo Please run setup.bat to install all dependencies:
    echo   setup.bat
    echo.
    pause
    exit /b 1
)

:: Check Node.js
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

:: Check FFmpeg (warning only, not critical)
echo Checking FFmpeg...
ffmpeg -version >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] FFmpeg found
) else (
    echo [WARNING] FFmpeg not found in PATH
    echo.
    echo FFmpeg is required for streaming functionality.
    echo You can configure FFmpeg path in app Settings.
    echo.
    echo Press any key to continue anyway...
    pause >nul
)

echo.
echo Starting Tubelive...
echo.
echo ----------------------------------------
echo.

:: Start the application
npm start

:: Check if app exited with error
if %errorlevel% neq 0 (
    echo.
    echo ========================================
    echo [ERROR] Application exited with error!
    echo ========================================
    echo.
    echo Troubleshooting:
    echo   - Check the error messages above
    echo   - Try running setup.bat again
    echo   - Check if all dependencies are installed
    echo   - Look for error logs in the app folder
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================
echo   Application closed normally
echo ========================================
echo.

@REM Made with Bob
