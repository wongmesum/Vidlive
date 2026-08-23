@echo off
echo ========================================
echo   Tubelive v4.1 - Portable Build
echo   PBMjayabaru
echo ========================================
echo.

echo [1/4] Checking Node.js installation...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)
echo Node.js: OK

echo.
echo [2/4] Checking npm installation...
npm --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: npm is not installed!
    pause
    exit /b 1
)
echo npm: OK

echo.
echo [3/4] Installing/Updating electron-builder...
call npm install --save-dev electron-builder
if errorlevel 1 (
    echo ERROR: Failed to install electron-builder!
    pause
    exit /b 1
)
echo electron-builder: OK

echo.
echo [4/4] Building portable executable...
echo This will create a single EXE file that can run without installation.
echo.
call npm run build:portable
if errorlevel 1 (
    echo ERROR: Build failed!
    pause
    exit /b 1
)

echo.
echo ========================================
echo   PORTABLE BUILD SUCCESSFUL!
echo ========================================
echo.
echo Portable EXE location: dist\Tubelive-Portable-4.1.0.exe
echo.
echo This file can be copied to any Windows computer and run directly.
echo No installation required!
echo.
echo File size: ~150-200 MB (includes all dependencies)
echo.
pause

@REM Made with Bob
