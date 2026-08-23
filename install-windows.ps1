# Tubelive v4.1.0 - PowerShell Installer
# Run as Administrator for best results
# Usage: Right-click -> Run with PowerShell

$Host.UI.RawUI.WindowTitle = "Tubelive v4.1.0 Installer"

function Write-Step($n, $msg) { Write-Host "`n[$n/4] $msg" -ForegroundColor Cyan }
function Write-OK($msg)       { Write-Host "  [OK] $msg" -ForegroundColor Green }
function Write-Warn($msg)     { Write-Host "  [!!] $msg" -ForegroundColor Yellow }
function Write-Err($msg)      { Write-Host "  [ERROR] $msg" -ForegroundColor Red }

Write-Host ""
Write-Host "  ============================================" -ForegroundColor Magenta
Write-Host "   Tubelive v3.0 - Auto Installer" -ForegroundColor Magenta
Write-Host "   Node.js + FFmpeg + npm packages" -ForegroundColor Magenta
Write-Host "  ============================================" -ForegroundColor Magenta

# ── Step 1: Node.js ──
Write-Step 1 "Mengecek / Install Node.js"
$nodeVer = node --version 2>$null
if ($nodeVer) {
    Write-OK "Node.js sudah ada: $nodeVer"
} else {
    Write-Host "  Menginstall Node.js LTS via winget..." -ForegroundColor Yellow
    winget install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    # Refresh PATH
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
    $nodeVer = node --version 2>$null
    if ($nodeVer) { Write-OK "Node.js berhasil diinstall: $nodeVer" }
    else {
        Write-Err "Node.js gagal diinstall. Download manual: https://nodejs.org"
        Write-Host "  Tekan Enter untuk keluar..." -ForegroundColor Gray
        Read-Host; exit 1
    }
}

# ── Step 2: FFmpeg ──
Write-Step 2 "Mengecek / Install FFmpeg"
$ffVer = ffmpeg -version 2>$null | Select-Object -First 1
if ($ffVer) {
    Write-OK "FFmpeg sudah ada: $($ffVer.Split(' ')[2])"
} else {
    Write-Host "  Menginstall FFmpeg via winget..." -ForegroundColor Yellow
    winget install Gyan.FFmpeg --silent --accept-package-agreements --accept-source-agreements
    # Refresh PATH
    $env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")
    $ffVer = ffmpeg -version 2>$null | Select-Object -First 1
    if ($ffVer) { Write-OK "FFmpeg berhasil diinstall" }
    else {
        Write-Warn "FFmpeg tidak terdeteksi di PATH."
        Write-Warn "Download manual: https://ffmpeg.org/download.html"
        Write-Warn "Atau atur path FFmpeg di Settings app nanti."
    }
}

# ── Step 3: npm install ──
Write-Step 3 "Menginstall npm dependencies"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir
Write-Host "  Working dir: $scriptDir" -ForegroundColor Gray
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Err "npm install gagal!"
    Read-Host "Tekan Enter untuk keluar"; exit 1
}
Write-OK "npm install berhasil!"

# ── Step 4: Verify ──
Write-Step 4 "Verifikasi instalasi"
$nodeOK   = (node --version 2>$null) -ne $null
$npmOK    = (npm --version 2>$null)  -ne $null
$ffmpegOK = (ffmpeg -version 2>$null) -ne $null
$electronOK = Test-Path "node_modules\.bin\electron.cmd"

if ($nodeOK)    { Write-OK "Node.js    : $(node --version)" } else { Write-Err "Node.js    : GAGAL" }
if ($npmOK)     { Write-OK "npm        : $(npm --version)" }  else { Write-Err "npm        : GAGAL" }
if ($ffmpegOK)  { Write-OK "FFmpeg     : OK" }                else { Write-Warn "FFmpeg     : Tidak di PATH (atur di Settings)" }
if ($electronOK){ Write-OK "Electron   : OK" }                else { Write-Err "Electron   : GAGAL (coba npm install ulang)" }

Write-Host ""
Write-Host "  ============================================" -ForegroundColor Magenta
Write-Host "   Instalasi selesai! Jalankan: run.bat" -ForegroundColor Green
Write-Host "  ============================================" -ForegroundColor Magenta
Write-Host ""
Read-Host "Tekan Enter untuk keluar"
