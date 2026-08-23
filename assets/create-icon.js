const fs = require('fs');
const path = require('path');

/**
 * Create Tubelive Application Icon
 * Generates a professional SVG logo for the Tubelive streaming application
 */

function createTubeliveLogo() {
  const size = 512;
  const centerX = size / 2;
  const centerY = size / 2;
  
  // Color scheme: Red to orange gradient (representing "live" streaming)
  const gradientStart = '#FF0000'; // YouTube red
  const gradientEnd = '#FF6B35';   // Orange
  const accentColor = '#FFFFFF';   // White
  const shadowColor = 'rgba(0, 0, 0, 0.3)';
  
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <!-- Main gradient for background -->
    <linearGradient id="bgGradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:${gradientStart};stop-opacity:1" />
      <stop offset="100%" style="stop-color:${gradientEnd};stop-opacity:1" />
    </linearGradient>
    
    <!-- Shine gradient for play button -->
    <linearGradient id="shineGradient" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" style="stop-color:rgba(255,255,255,0.3);stop-opacity:1" />
      <stop offset="100%" style="stop-color:rgba(255,255,255,0);stop-opacity:1" />
    </linearGradient>
    
    <!-- Shadow filter -->
    <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="8"/>
      <feOffset dx="0" dy="4" result="offsetblur"/>
      <feComponentTransfer>
        <feFuncA type="linear" slope="0.3"/>
      </feComponentTransfer>
      <feMerge>
        <feMergeNode/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>
  
  <!-- Background circle with gradient -->
  <circle cx="${centerX}" cy="${centerY}" r="240" fill="url(#bgGradient)" filter="url(#shadow)"/>
  
  <!-- Inner circle for depth -->
  <circle cx="${centerX}" cy="${centerY}" r="220" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="2"/>
  
  <!-- Play button triangle (centered) -->
  <g transform="translate(${centerX}, ${centerY})">
    <!-- Shadow for play button -->
    <polygon points="-60,-80 -60,80 100,0" fill="${shadowColor}" transform="translate(3, 3)"/>
    
    <!-- Main play button -->
    <polygon points="-60,-80 -60,80 100,0" fill="${accentColor}" filter="url(#shadow)"/>
    
    <!-- Shine effect on play button -->
    <polygon points="-60,-80 -60,80 100,0" fill="url(#shineGradient)" opacity="0.3"/>
  </g>
  
  <!-- "LIVE" indicator dot (top right) -->
  <circle cx="380" cy="132" r="28" fill="${accentColor}" filter="url(#shadow)"/>
  <circle cx="380" cy="132" r="20" fill="${gradientStart}">
    <animate attributeName="opacity" values="1;0.5;1" dur="1.5s" repeatCount="indefinite"/>
  </circle>
  
  <!-- Tubelive text (bottom) -->
  <text x="${centerX}" y="440" font-family="Arial, sans-serif" font-size="56" font-weight="bold" 
        fill="${accentColor}" text-anchor="middle" filter="url(#shadow)">
    TubeLive
  </text>
  
  <!-- Subtle ring animation effect -->
  <circle cx="${centerX}" cy="${centerY}" r="240" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="3">
    <animate attributeName="r" values="240;250;240" dur="3s" repeatCount="indefinite"/>
    <animate attributeName="opacity" values="0.2;0;0.2" dur="3s" repeatCount="indefinite"/>
  </circle>
</svg>`;

  return svg;
}

function saveSVG() {
  const svg = createTubeliveLogo();
  const outputPath = path.join(__dirname, 'icon.svg');
  
  fs.writeFileSync(outputPath, svg, 'utf8');
  console.log(`✓ SVG icon created: ${outputPath}`);
  console.log('  Size: 512x512');
  console.log('  Design: Play button with "LIVE" indicator');
  console.log('  Colors: Red to orange gradient (YouTube/streaming theme)');
  console.log('\nNext steps:');
  console.log('  1. Convert to PNG: Use an online converter or ImageMagick');
  console.log('  2. Command: magick convert icon.svg -resize 512x512 icon.png');
  console.log('  3. Or use: https://cloudconvert.com/svg-to-png');
}

// Run if executed directly
if (require.main === module) {
  saveSVG();
}

module.exports = { createTubeliveLogo, saveSVG };

// Made with Bob
