# Tubelive Application Assets

This directory contains the application logo and icon files for the Tubelive streaming application.

## Files

### Icon Files
- **icon.svg** - Vector logo (512x512, scalable)
- **icon.png** - Raster logo (512x512 PNG with transparency)

### Generation Scripts
- **create-icon.js** - Node.js script to generate the SVG logo
- **convert-svg-to-png.js** - Node.js script to convert SVG to PNG using Sharp
- **convert-icon.ps1** - PowerShell script for SVG to PNG conversion (fallback)
- **svg-to-png.js** - Helper script with conversion instructions

## Logo Design

The Tubelive logo features:
- **Design**: Play button with "LIVE" indicator
- **Colors**: Red to orange gradient (YouTube/streaming theme)
- **Style**: Modern, professional, recognizable at small sizes
- **Elements**:
  - Circular background with gradient (red #FF0000 to orange #FF6B35)
  - White play button triangle (centered)
  - Animated "LIVE" indicator dot (top right)
  - "TubeLive" text at bottom
  - Subtle pulsing ring animation effect

## Usage

### Regenerate Logo
To regenerate the logo from scratch:

```bash
# Generate SVG
cd assets
node create-icon.js

# Convert to PNG
node convert-svg-to-png.js
```

### Build Configuration
The logo is configured in `package.json`:
```json
"build": {
  "icon": "assets/icon.png"
}
```

Electron-builder will automatically:
- Convert PNG to .ico for Windows installer
- Generate all required icon sizes
- Include icon in the application executable

### Manual Conversion
If automatic conversion fails, you can manually convert SVG to PNG:

1. **Using ImageMagick**:
   ```bash
   magick convert icon.svg -resize 512x512 icon.png
   ```

2. **Using Inkscape**:
   ```bash
   inkscape icon.svg --export-type=png --export-filename=icon.png -w 512 -h 512
   ```

3. **Using Online Tool**:
   - Visit https://cloudconvert.com/svg-to-png
   - Upload icon.svg
   - Set size to 512x512
   - Download as icon.png

4. **Using Browser**:
   - Open icon.svg in Chrome/Edge
   - Right-click and "Save image as..."
   - Save as PNG format

## Technical Details

- **Format**: PNG with alpha transparency
- **Size**: 512x512 pixels
- **Color Space**: sRGB
- **Bit Depth**: 32-bit (8-bit per channel + alpha)
- **Compression**: PNG optimized

## License

Copyright © 2025 PBMjayabaru
Part of the Tubelive application.