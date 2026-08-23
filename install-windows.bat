@echo off
title Tubelive v4.1.0 - Installer
color 0A
echo.
echo  ============================================
echo   Tubelive v3.0 - Auto Installer
echo   Node.js + FFmpeg + Dependencies
echo  ============================================
echo.

:: Check winget availability
winget --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [!] winget tidak ditemukan.
    echo [!] Pastikan Windows 10/11 sudah diupdate.
    echo [!] Download manual:
    echo     Node.js : https://nodejs.org
    echo     FFmpeg  : https://ffmpeg.org/download.html
    pause
    exit /b 1
)

echo [1/4] Mengecek Node.js...
node --version >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] Node.js sudah terinstall:
    node --version
) else (
    echo [>>] Menginstall Node.js via winget...
    winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo [!] Install Node.js gagal. Download manual: https://nodejs.org
        pause
        exit /b 1
    )
    echo [OK] Node.js berhasil diinstall!
    :: Refresh PATH
    call refreshenv >nul 2>&1
)

echo.
echo [2/4] Mengecek FFmpeg...
ffmpeg -version >nul 2>&1
if %errorlevel% == 0 (
    echo [OK] FFmpeg sudah terinstall
) else (
    echo [>>] Menginstall FFmpeg via winget...
    winget install Gyan.FFmpeg --silent --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo [!] Install FFmpeg via winget gagal. Mencoba dengan choco...
        choco install ffmpeg -y >nul 2>&1
        if %errorlevel% neq 0 (
            echo [!] Install FFmpeg gagal.
            echo [!] Download manual: https://ffmpeg.org/download.html
            echo [!] Extract dan tambahkan folder bin ke PATH Windows.
            echo.
            echo [!] Lanjut install npm packages dulu...
        )
    ) else (
        echo [OK] FFmpeg berhasil diinstall!
    )
)

echo.
echo [3/4] Menginstall npm dependencies...
call npm install
if %errorlevel% neq 0 (
    echo [!] npm install gagal!
    pause
    exit /b 1
)
echo [OK] Dependencies berhasil diinstall!

echo.
echo [4/4] Verifikasi instalasi...
node --version >nul 2>&1 && echo [OK] Node.js : OK || echo [!!] Node.js : GAGAL
npm --version >nul 2>&1  && echo [OK] npm     : OK || echo [!!] npm     : GAGAL
ffmpeg -version >nul 2>&1 && echo [OK] FFmpeg  : OK || echo [!!] FFmpeg  : Belum ada di PATH ^(atur manual di Settings app^)

echo.
echo  ============================================
echo   Instalasi selesai!
echo   Jalankan: run.bat
echo  ============================================
echo.
pause
