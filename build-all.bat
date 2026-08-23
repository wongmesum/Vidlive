@echo off
echo ========================================
echo   Tubelive v4.1 - Build All Versions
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
echo [4/4] Building all versions...
echo This will create both installer and portable versions.
echo.
call npm run build:all
if errorlevel 1 (
    echo ERROR: Build failed!
    pause
    exit /b 1
)

echo.
echo ========================================
echo   BUILD ALL SUCCESSFUL!
echo ========================================
echo.
echo Output files in dist\ folder:
echo   1. Tubelive-Setup-4.1.0.exe (Installer)
echo   2. Tubelive-Portable-4.1.0.exe (Portable)
echo.
echo Installer: Requires installation, creates shortcuts
echo Portable: No installation, run directly from any location
echo.
pause

@REM Made with Bob
