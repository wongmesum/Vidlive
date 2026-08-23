# PowerShell script to convert SVG to PNG using Windows capabilities
# This uses the Windows Presentation Foundation (WPF) to render SVG

$svgPath = Join-Path $PSScriptRoot "icon.svg"
$pngPath = Join-Path $PSScriptRoot "icon.png"

Write-Host "Converting SVG to PNG..." -ForegroundColor Cyan
Write-Host "Source: $svgPath" -ForegroundColor Gray
Write-Host "Target: $pngPath" -ForegroundColor Gray
Write-Host ""

# Check if SVG exists
if (-not (Test-Path $svgPath)) {
    Write-Host "Error: icon.svg not found!" -ForegroundColor Red
    exit 1
}

# Try using Inkscape if available
$inkscape = Get-Command inkscape -ErrorAction SilentlyContinue
if ($inkscape) {
    Write-Host "Using Inkscape..." -ForegroundColor Green
    & inkscape $svgPath --export-type=png --export-filename=$pngPath -w 512 -h 512
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Success: PNG created successfully using Inkscape!" -ForegroundColor Green
        exit 0
    }
}

# Try using ImageMagick if available
$magick = Get-Command magick -ErrorAction SilentlyContinue
if ($magick) {
    Write-Host "Using ImageMagick..." -ForegroundColor Green
    & magick convert $svgPath -resize 512x512 $pngPath
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Success: PNG created successfully using ImageMagick!" -ForegroundColor Green
        exit 0
    }
}

# Fallback: Create a simple placeholder PNG or use .NET
Write-Host "No converter found. Creating using .NET..." -ForegroundColor Yellow

try {
    Add-Type -AssemblyName System.Drawing
    Add-Type -AssemblyName System.Windows.Forms
    
    # Read SVG content
    $svgContent = Get-Content $svgPath -Raw
    
    # Create a bitmap
    $bitmap = New-Object System.Drawing.Bitmap 512, 512
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.Clear([System.Drawing.Color]::Transparent)
    
    # Note: .NET doesn't natively support SVG rendering well
    # This is a fallback that creates a basic placeholder
    Write-Host "Warning: .NET fallback creates a basic placeholder" -ForegroundColor Yellow
    Write-Host "For best results, install ImageMagick or Inkscape" -ForegroundColor Yellow
    
    # Draw a simple red circle as placeholder
    $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 0, 0))
    $graphics.FillEllipse($brush, 50, 50, 412, 412)
    
    # Save as PNG
    $bitmap.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose()
    $bitmap.Dispose()
    
    Write-Host "Success: Placeholder PNG created" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "IMPORTANT: For production, convert the SVG properly using:" -ForegroundColor Cyan
    Write-Host "  1. Install ImageMagick: https://imagemagick.org/script/download.php" -ForegroundColor Gray
    Write-Host "  2. Or use online: https://cloudconvert.com/svg-to-png" -ForegroundColor Gray
    Write-Host "  3. Or open icon.svg in browser and save as PNG" -ForegroundColor Gray
    
} catch {
    Write-Host "Error: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Please convert manually:" -ForegroundColor Yellow
    Write-Host "  1. Open icon.svg in a web browser" -ForegroundColor Gray
    Write-Host "  2. Right-click and Save image as" -ForegroundColor Gray
    Write-Host "  3. Save as icon.png in the assets folder" -ForegroundColor Gray
    exit 1
}

# Made with Bob
