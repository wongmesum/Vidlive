/**
 * F9: Thumbnail Generator — Extract frame dari video
 */
'use strict';

const { execFile } = require('child_process');
const path = require('path');
const fs   = require('fs');

/**
 * Generate a single thumbnail from a video.
 * @param {string} videoPath - input video file
 * @param {string} outputPath - output JPEG path
 * @param {number} seekSeconds - seek position in seconds (default 5)
 * @param {number} width - output width (default 1280)
 * @param {number} height - output height (default 720)
 * @param {string} ffmpegPath - path to ffmpeg binary
 * @returns {Promise<{success, outputPath, error}>}
 */
function generateThumbnail(videoPath, outputPath, seekSeconds = 5, width = 1280, height = 720, ffmpegPath = 'ffmpeg') {
  return new Promise((resolve) => {
    const args = [
      '-y',
      '-ss', String(seekSeconds),
      '-i', videoPath,
      '-frames:v', '1',
      '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
      '-q:v', '2',
      outputPath,
    ];

    execFile(ffmpegPath, args, (err, stdout, stderr) => {
      if (err) {
        resolve({ success: false, outputPath: null, error: err.message });
      } else {
        resolve({ success: true, outputPath, error: null });
      }
    });
  });
}

/**
 * Generate multiple thumbnails at evenly spaced intervals.
 * @param {string} videoPath
 * @param {number} count - number of thumbnails to generate
 * @param {string} outputDir - directory to save thumbnails
 * @param {number} width
 * @param {number} height
 * @param {string} ffmpegPath
 * @returns {Promise<Array<{success, outputPath, error, index}>>}
 */
async function generateMultiple(videoPath, count = 4, outputDir, width = 320, height = 180, ffmpegPath = 'ffmpeg') {
  // First, get video duration
  const duration = await getVideoDuration(videoPath, ffmpegPath);
  if (!duration) {
    return [{ success: false, outputPath: null, error: 'Could not determine video duration', index: 0 }];
  }

  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const results = [];
  for (let i = 0; i < count; i++) {
    const seekSec = Math.floor((duration / (count + 1)) * (i + 1));
    const baseName = path.basename(videoPath, path.extname(videoPath));
    const outPath = path.join(outputDir, `${baseName}_thumb_${i + 1}.jpg`);
    const r = await generateThumbnail(videoPath, outPath, seekSec, width, height, ffmpegPath);
    results.push({ ...r, index: i, seekSec });
  }
  return results;
}

/**
 * Get video duration in seconds using ffprobe.
 */
function getVideoDuration(videoPath, ffmpegPath = 'ffmpeg') {
  const ffprobePath = ffmpegPath.replace(/ffmpeg(\.exe)?$/i, 'ffprobe$1');
  return new Promise((resolve) => {
    const args = ['-v', 'quiet', '-print_format', 'json', '-show_format', videoPath];
    execFile(ffprobePath, args, (err, stdout) => {
      if (err) { resolve(null); return; }
      try {
        const data = JSON.parse(stdout);
        resolve(parseFloat(data.format.duration) || null);
      } catch {
        resolve(null);
      }
    });
  });
}

module.exports = { generateThumbnail, generateMultiple, getVideoDuration };
