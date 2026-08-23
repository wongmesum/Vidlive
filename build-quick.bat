@echo off
echo ========================================
echo   Tubelive v4.1 - Quick Build
echo   PBMjayabaru
echo ========================================
echo.

echo Building Windows installer...
call npm run build

if errorlevel 1 (
    echo.
    echo ERROR: Build failed!
    echo Try running build.bat instead for a full build.
    pause
    exit /b 1
)

echo.
echo ========================================
echo   BUILD SUCCESSFUL!
echo ========================================
echo.
echo Installer: dist\Tubelive-Setup-4.1.0.exe
echo.
pause

@REM Made with Bob
