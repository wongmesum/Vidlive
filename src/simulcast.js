/**
 * F1: SimulcastManager — Stream ke banyak channel sekaligus
 * Setiap channel mendapat FFmpeg process sendiri.
 */
'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const os = require('os');

class SimulcastManager extends EventEmitter {
  constructor() {
    super();
    // Map<simulcastId, { channels: Map<channelId, {proc, cfg}>, config, startTime }>
    this._simulcasts = new Map();
    this._idCounter = 0;
  }

  /**
   * Start streaming to multiple channels simultaneously.
   * @param {Array} channels - [{ name, rtmpUrl, streamKey }]
   * @param {Object} streamConfig - { videoPath, aspectRatio, quality, loop, ffmpegPath, overlayArgs }
   * @returns {{ simulcastId, results: [{channelName, streamId, success, error}] }}
   */
  async startSimulcast(channels, streamConfig) {
    const simulcastId = `simulcast_${++this._idCounter}_${Date.now()}`;
    const channelMap = new Map();
    const results = [];

    for (const ch of channels) {
      const streamId = `${simulcastId}_${ch.name.replace(/\s+/g, '_')}`;
      // F30: pass per-channel quality/aspectRatio overrides
      const chOverride = { quality: ch.quality, aspectRatio: ch.aspectRatio };
      const args = this._buildArgs(streamConfig, ch.rtmpUrl, ch.streamKey, chOverride);
      const ffmpegBin = streamConfig.ffmpegPath || 'ffmpeg';

      let proc;
      try {
        proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (err) {
        results.push({ channelName: ch.name, streamId, success: false, error: err.message });
        continue;
      }

      proc.stderr.on('data', chunk => {
        this.emit('log', { simulcastId, streamId, channelName: ch.name, line: chunk.toString() });
      });

      proc.on('close', code => {
        channelMap.delete(streamId);
        this.emit('ended', { simulcastId, streamId, channelName: ch.name, code });
        if (channelMap.size === 0) {
          this._simulcasts.delete(simulcastId);
          this.emit('simulcast-ended', { simulcastId });
        }
      });

      proc.on('error', err => {
        this.emit('error', { simulcastId, streamId, channelName: ch.name, error: err.message });
      });

      channelMap.set(streamId, { proc, cfg: { ...streamConfig, rtmpUrl: ch.rtmpUrl, streamKey: ch.streamKey }, channelName: ch.name });
      results.push({ channelName: ch.name, streamId, success: true });
    }

    if (channelMap.size > 0) {
      this._simulcasts.set(simulcastId, { channels: channelMap, config: streamConfig, startTime: Date.now() });
    }

    return { simulcastId, results };
  }

  /**
   * Stop all streams in a simulcast.
   */
  stopSimulcast(simulcastId) {
    const entry = this._simulcasts.get(simulcastId);
    if (!entry) return false;
    for (const [, { proc }] of entry.channels) {
      try { proc.kill('SIGTERM'); } catch {}
    }
    entry.channels.clear();
    this._simulcasts.delete(simulcastId);
    return true;
  }

  /**
   * Stop a single stream within a simulcast.
   */
  stopChannel(simulcastId, streamId) {
    const entry = this._simulcasts.get(simulcastId);
    if (!entry) return false;
    const ch = entry.channels.get(streamId);
    if (!ch) return false;
    try { ch.proc.kill('SIGTERM'); } catch {}
    entry.channels.delete(streamId);
    return true;
  }

  stopAll() {
    for (const [id] of this._simulcasts) this.stopSimulcast(id);
  }

  getActiveSimulcasts() {
    const result = [];
    for (const [id, entry] of this._simulcasts) {
      result.push({
        simulcastId: id,
        startTime: entry.startTime,
        channels: Array.from(entry.channels.entries()).map(([sid, ch]) => ({
          streamId: sid,
          channelName: ch.channelName,
        })),
      });
    }
    return result;
  }

  /**
   * F30: Build FFmpeg args for one simulcast channel.
   * Channels can override quality and aspectRatio individually.
   * @param {Object} cfg  - global stream config
   * @param {string} rtmpUrl
   * @param {string} streamKey
   * @param {Object} [chOverride] - per-channel overrides: { quality, aspectRatio }
   */
  _buildArgs(cfg, rtmpUrl, streamKey, chOverride = {}) {
    const rtmp = `${rtmpUrl}/${streamKey}`;
    const resMap = {
      '16:9': { '480p': '854x480', '720p': '1280x720', '1080p': '1920x1080', '4K': '3840x2160' },
      '9:16': { '480p': '480x854', '720p': '720x1280', '1080p': '1080x1920', '4K': '2160x3840' },
      '1:1':  { '480p': '480x480', '720p': '720x720',  '1080p': '1080x1080', '4K': '2160x2160' },
      '4:3':  { '480p': '640x480', '720p': '960x720',  '1080p': '1440x1080', '4K': '2880x2160' },
    };
    const bitrateMap = { '480p': '1500k', '720p': '3000k', '1080p': '6000k', '4K': '15000k' };

    // F30: per-channel quality override takes precedence over global cfg
    const quality      = chOverride.quality      || cfg.quality      || '720p';
    const aspectRatio  = chOverride.aspectRatio   || cfg.aspectRatio  || '16:9';

    const res = (resMap[aspectRatio] || resMap['16:9'])[quality] || '1280x720';
    const vb = bitrateMap[quality] || '3000k';
    // FIX BUG-05: overlayArgs may contain a scale from the global config's resolution.
    // If per-channel quality override is active, rebuild the vf with the correct resolution,
    // replacing any existing scale= with the per-channel one.
    let vfChain;
    if (cfg.overlayArgs) {
      // Replace scale=WxH or scale=W:H with the per-channel resolution
      vfChain = cfg.overlayArgs.replace(/scale=\d+[x:]\d+/g, `scale=${res}`);
    } else {
      vfChain = `scale=${res},setsar=1`;
    }

    return [
      '-re',
      ...(cfg.loop ? ['-stream_loop', '-1'] : []),
      '-i', cfg.videoPath,
      '-vf', vfChain.includes('scale=') ? vfChain : `scale=${res},setsar=1,${vfChain}`,
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', vb, '-maxrate', vb, '-bufsize', `${parseInt(vb) * 2}k`,
      '-pix_fmt', 'yuv420p', '-g', '60',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
      '-f', 'flv', rtmp,
    ];
  }
}

module.exports = new SimulcastManager();
