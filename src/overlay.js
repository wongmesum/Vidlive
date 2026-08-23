/**
 * F3: Overlay Builder — Build FFmpeg -vf filter chain
 * Supports: scale, watermark PNG, crawl text, countdown
 */
'use strict';

const path = require('path');

const POSITIONS = {
  'top-left':     { x: '10',          y: '10' },
  'top-right':    { x: 'W-w-10',      y: '10' },
  'bottom-left':  { x: '10',          y: 'H-h-10' },
  'bottom-right': { x: 'W-w-10',      y: 'H-h-10' },
  'center':       { x: '(W-w)/2',     y: '(H-h)/2' },
};

/**
 * Build a complete -vf filter chain string.
 *
 * @param {Object} opts
 * @param {string}  opts.resolution        - e.g. "1280x720" (already computed)
 * @param {string}  [opts.watermarkPath]   - absolute path to PNG logo
 * @param {string}  [opts.watermarkPos]    - one of POSITIONS keys
 * @param {number}  [opts.watermarkOpacity]- 0.0–1.0
 * @param {string}  [opts.crawlText]       - running text at bottom
 * @param {number}  [opts.crawlSpeed]      - pixels/sec (default 80)
 * @param {string}  [opts.fontColor]       - default 'white'
 * @param {number}  [opts.fontSize]        - default 24
 * @param {string}  [opts.fontFile]        - path to .ttf (optional)
 * @param {boolean} [opts.showTimestamp]   - overlay current time
 * @returns {string} filter chain for ffmpeg -vf
 */
function buildFilterChain(opts = {}) {
  const { resolution = '1280x720' } = opts;

  // FIX BUG-02: Watermark requires filter_complex — delegate immediately, no dead-code paths
  if (opts.watermarkPath) {
    return _buildComplexWatermark(opts, resolution);
  }

  const filters = [];

  // 1. Scale
  filters.push(`scale=${resolution},setsar=1`);

  // 3. Crawl text (marquee)
  if (opts.crawlText) {
    const speed  = opts.crawlSpeed  || 80;
    const color  = opts.fontColor   || 'white';
    const size   = opts.fontSize    || 24;
    const text   = opts.crawlText.replace(/'/g, "\\'").replace(/:/g, '\\:');
    const fontArg = opts.fontFile ? `:fontfile='${opts.fontFile.replace(/\\/g, '/').replace(/:/g, '\\:')}'` : '';
    filters.push(
      `drawtext=text='${text}'${fontArg}:fontcolor=${color}:fontsize=${size}` +
      `:x=w-t*${speed}:y=h-th-10:box=1:boxcolor=black@0.5:boxborderw=5`
    );
  }

  // 4. Timestamp overlay
  if (opts.showTimestamp) {
    filters.push(
      `drawtext=text='%{localtime\\:%H\\\\:%M\\\\:%S}':fontcolor=white:fontsize=20:x=10:y=10:box=1:boxcolor=black@0.4`
    );
  }

  // 5. Subtitle burn-in (F25) — must be after scale
  if (opts.subtitlePath) {
    const escapedSub = opts.subtitlePath.replace(/\\/g, '/').replace(/:/g, '\\:');
    const ext = opts.subtitlePath.split('.').pop().toLowerCase();
    const fontSize = opts.subtitleFontSize || 18;
    const fontColor = opts.subtitleFontColor || 'white';
    if (ext === 'ass') {
      filters.push(`ass='${escapedSub}'`);
    } else {
      // SRT or VTT
      filters.push(`subtitles='${escapedSub}':force_style='FontName=Arial,FontSize=${fontSize},PrimaryColour=&H${_hexToAssColor(fontColor)}'`);
    }
  }

  return filters.join(',');
}

function _buildComplexWatermark(opts, resolution) {
  // For watermark we need -filter_complex, but main.js should handle that.
  // Return a special object that main.js can detect.
  const pos = POSITIONS[opts.watermarkPos] || POSITIONS['bottom-right'];
  const opacity = opts.watermarkOpacity != null ? opts.watermarkOpacity : 1;
  const escapedPath = opts.watermarkPath.replace(/\\/g, '/').replace(/:/g, '\\:');

  let result = {
    isComplex: true,
    filterComplex: '',
    extraInputs: ['-i', opts.watermarkPath],
    mapVideo: '[vout]',
  };

  // Build first filter segment — chroma key before scale if enabled
  const ckPart = (opts.chromaKey && opts.chromaKey.enabled)
    ? `${chromaKeyFilter(opts.chromaKey)},`
    : '';
  const parts = [`[0:v]${ckPart}scale=${resolution},setsar=1[base]`];
  if (opts.watermarkPath) {
    parts.push(`[1:v]format=rgba,colorchannelmixer=aa=${opacity}[logo]`);
    parts.push(`[base][logo]overlay=${pos.x}:${pos.y}[vout]`);
  }

  if (opts.crawlText) {
    const speed = opts.crawlSpeed || 80;
    const color = opts.fontColor  || 'white';
    const size  = opts.fontSize   || 24;
    const text  = opts.crawlText.replace(/'/g, "\\'").replace(/:/g, '\\:');
    parts[parts.length - 1] = parts[parts.length - 1].replace('[vout]', '[vtext]');
    parts.push(
      `[vtext]drawtext=text='${text}':fontcolor=${color}:fontsize=${size}` +
      `:x=w-t*${speed}:y=h-th-10:box=1:boxcolor=black@0.5[vout]`
    );
  }

  // Subtitle burn-in (F25) in complex filter
  if (opts.subtitlePath) {
    const escapedSub = opts.subtitlePath.replace(/\\/g, '/').replace(/:/g, '\\:');
    const ext = opts.subtitlePath.split('.').pop().toLowerCase();
    const fontSize = opts.subtitleFontSize || 18;
    const subFilter = ext === 'ass'
      ? `ass='${escapedSub}'`
      : `subtitles='${escapedSub}':force_style='FontName=Arial,FontSize=${fontSize}'`;
    parts[parts.length - 1] = parts[parts.length - 1].replace('[vout]', '[vsub]');
    parts.push(`[vsub]${subFilter}[vout]`);
  }

  result.filterComplex = parts.join(';');
  return result;
}

/**
 * Build chroma key filter string segment.
 * @param {Object} ck - { color, similarity, blend }
 * @returns {string}
 */
function chromaKeyFilter(ck = {}) {
  const color      = (ck.color || '#00FF00').replace('#', '0x');
  const similarity = ck.similarity != null ? ck.similarity : 0.1;
  const blend      = ck.blend      != null ? ck.blend      : 0.05;
  return `chromakey=color=${color}:similarity=${similarity}:blend=${blend}`;
}

/**
 * Build a simple -vf string without watermark (safe for single-input FFmpeg).
 */
function buildSimpleVF(opts = {}) {
  const { resolution = '1280x720' } = opts;
  const parts = [];
  // Chroma key FIRST (before scale) so keying works on original colors
  if (opts.chromaKey && opts.chromaKey.enabled) {
    parts.push(chromaKeyFilter(opts.chromaKey));
  }
  parts.push(`scale=${resolution},setsar=1`);

  if (opts.crawlText) {
    const speed = opts.crawlSpeed || 80;
    const color = opts.fontColor  || 'white';
    const size  = opts.fontSize   || 24;
    const text  = opts.crawlText.replace(/'/g, "\\'").replace(/:/g, '\\:');
    parts.push(
      `drawtext=text='${text}':fontcolor=${color}:fontsize=${size}` +
      `:x=w-t*${speed}:y=h-th-10:box=1:boxcolor=black@0.5:boxborderw=5`
    );
  }

  if (opts.showTimestamp) {
    parts.push(`drawtext=text='%{localtime\\:%H\\\\:%M\\\\:%S}':fontcolor=white:fontsize=20:x=10:y=10:box=1:boxcolor=black@0.4`);
  }

  // Subtitle burn-in (F25)
  if (opts.subtitlePath) {
    const escapedSub = opts.subtitlePath.replace(/\\/g, '/').replace(/:/g, '\\:');
    const ext = opts.subtitlePath.split('.').pop().toLowerCase();
    const fontSize = opts.subtitleFontSize || 18;
    const fontColor = opts.subtitleFontColor || 'white';
    if (ext === 'ass') {
      parts.push(`ass='${escapedSub}'`);
    } else {
      parts.push(`subtitles='${escapedSub}':force_style='FontName=Arial,FontSize=${fontSize},PrimaryColour=&H${_hexToAssColor(fontColor)}'`);
    }
  }

  return parts.join(',');
}

/**
 * Convert hex color like #FFFFFF or 'white' to ASS color format BBGGRR (no alpha).
 */
function _hexToAssColor(colorStr) {
  const named = { white: 'ffffff', yellow: 'ffff00', red: 'ff0000', cyan: '00ffff', green: '00ff00' };
  const hex = (named[colorStr] || colorStr.replace('#', '')).toLowerCase();
  if (hex.length === 6) {
    // ASS uses BBGGRR
    return `${hex[4]}${hex[5]}${hex[2]}${hex[3]}${hex[0]}${hex[1]}`.toUpperCase();
  }
  return 'FFFFFF';
}

module.exports = { buildFilterChain, buildSimpleVF, chromaKeyFilter, POSITIONS };
