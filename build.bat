@echo off
echo ========================================
echo   Tubelive v4.1 - Build Script
echo   PBMjayabaru
echo ========================================
echo.

echo [1/5] Checking Node.js installation...
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)
echo Node.js: OK

echo.
echo [2/5] Checking npm installation...
npm --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: npm is not installed!
    pause
    exit /b 1
)
echo npm: OK

echo.
echo [3/5] Installing dependencies...
call npm install
if errorlevel 1 (
    echo ERROR: Failed to install dependencies!
    pause
    exit /b 1
)
echo Dependencies: OK

echo.
echo [4/5] Installing electron-builder...
call npm install --save-dev electron-builder
if errorlevel 1 (
    echo ERROR: Failed to install electron-builder!
    pause
    exit /b 1
)
echo electron-builder: OK

echo.
echo [5/5] Building Windows installer...
call npm run build
if errorlevel 1 (
    echo ERROR: Build failed!
    pause
    exit /b 1
)

echo.
echo ========================================
echo   BUILD SUCCESSFUL!
echo ========================================
echo.
echo Installer location: dist\Tubelive-Setup-4.1.0.exe
echo.
echo You can now distribute this installer file.
echo.
pause

@REM Made with Bob
