const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

/**
 * Convert SVG to PNG using Sharp library
 */

async function convertSVGtoPNG() {
  const svgPath = path.join(__dirname, 'icon.svg');
  const pngPath = path.join(__dirname, 'icon.png');
  
  console.log('Converting SVG to PNG using Sharp...');
  console.log(`Source: ${svgPath}`);
  console.log(`Target: ${pngPath}`);
  
  try {
    // Read SVG file
    const svgBuffer = fs.readFileSync(svgPath);
    
    // Convert to PNG with Sharp
    await sharp(svgBuffer)
      .resize(512, 512)
      .png()
      .toFile(pngPath);
    
    console.log('✓ PNG icon created successfully!');
    console.log('  Size: 512x512');
    console.log('  Format: PNG with transparency');
    console.log(`  Location: ${pngPath}`);
    
    return true;
  } catch (error) {
    console.error('Error converting SVG to PNG:', error.message);
    console.log('\nFallback options:');
    console.log('  1. Open icon.svg in a web browser');
    console.log('  2. Right-click and "Save image as..."');
    console.log('  3. Save as icon.png (512x512)');
    return false;
  }
}

// Run if executed directly
if (require.main === module) {
  convertSVGtoPNG()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

module.exports = { convertSVGtoPNG };

// Made with Bob
