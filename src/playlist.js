/**
 * F2: PlaylistManager — Video queue yang dimainkan berurutan otomatis
 */
'use strict';

const { EventEmitter } = require('events');
const { spawn } = require('child_process');

class PlaylistManager extends EventEmitter {
  constructor() {
    super();
    // Map<playlistId, PlaylistEntry>
    this._playlists = new Map();
  }

  /**
   * Create a playlist configuration (does not start it).
   */
  create(id, { videos, channelIndex, rtmpUrl, streamKey, quality, aspectRatio, loop, ffmpegPath }) {
    if (this._playlists.has(id)) this.stop(id);
    this._playlists.set(id, {
      id,
      videos: [...videos],
      currentIndex: 0,
      rtmpUrl, streamKey, quality, aspectRatio, loop,
      ffmpegPath: ffmpegPath || 'ffmpeg',
      status: 'idle',
      proc: null,
      streamId: null,
    });
    return id;
  }

  /**
   * Start playing a playlist.
   */
  start(id) {
    const pl = this._playlists.get(id);
    if (!pl) throw new Error(`Playlist ${id} not found`);
    if (pl.status === 'playing') return;
    pl.status = 'playing';
    pl.currentIndex = 0;
    this._playNext(id);
  }

  _playNext(id) {
    const pl = this._playlists.get(id);
    if (!pl || pl.status !== 'playing') return;

    if (pl.currentIndex >= pl.videos.length) {
      if (pl.loop) {
        pl.currentIndex = 0;
      } else {
        pl.status = 'finished';
        this.emit('finished', { id });
        return;
      }
    }

    const videoPath = pl.videos[pl.currentIndex];
    const streamId  = `pl_${id}_${pl.currentIndex}_${Date.now()}`;
    pl.streamId = streamId;

    this.emit('track-start', { id, streamId, index: pl.currentIndex, videoPath, total: pl.videos.length });

    const args = this._buildArgs(pl, videoPath);
    let proc;
    try {
      proc = spawn(pl.ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      this.emit('error', { id, error: err.message });
      pl.status = 'error';
      return;
    }

    pl.proc = proc;

    proc.stderr.on('data', chunk => {
      this.emit('log', { id, streamId, line: chunk.toString() });
    });

    proc.on('close', code => {
      pl.proc = null;
      if (pl.status !== 'playing') return;
      pl.currentIndex++;
      this.emit('track-end', { id, streamId, index: pl.currentIndex - 1, code });
      // Small delay before next video
      setTimeout(() => this._playNext(id), 1000);
    });

    proc.on('error', err => {
      this.emit('error', { id, error: err.message });
    });
  }

  stop(id) {
    const pl = this._playlists.get(id);
    if (!pl) return false;
    pl.status = 'stopped';
    if (pl.proc) {
      try { pl.proc.kill('SIGTERM'); } catch {}
      pl.proc = null;
    }
    this.emit('stopped', { id });
    return true;
  }

  remove(id) {
    this.stop(id);
    this._playlists.delete(id);
  }

  getStatus(id) {
    const pl = this._playlists.get(id);
    if (!pl) return null;
    return {
      id: pl.id,
      status: pl.status,
      currentIndex: pl.currentIndex,
      current: pl.videos[pl.currentIndex] || null,
      total: pl.videos.length,
      remaining: pl.videos.length - pl.currentIndex,
      loop: pl.loop,
    };
  }

  getAll() {
    return Array.from(this._playlists.values()).map(pl => this.getStatus(pl.id));
  }

  stopAll() {
    for (const [id] of this._playlists) this.stop(id);
  }

  _buildArgs(pl, videoPath) {
    const resMap = {
      '16:9': { '480p': '854x480', '720p': '1280x720', '1080p': '1920x1080', '4K': '3840x2160' },
      '9:16': { '480p': '480x854', '720p': '720x1280', '1080p': '1080x1920', '4K': '2160x3840' },
      '1:1':  { '480p': '480x480', '720p': '720x720',  '1080p': '1080x1080', '4K': '2160x2160' },
      '4:3':  { '480p': '640x480', '720p': '960x720',  '1080p': '1440x1080', '4K': '2880x2160' },
    };
    const bitrateMap = { '480p': '1500k', '720p': '3000k', '1080p': '6000k', '4K': '15000k' };
    const res = (resMap[pl.aspectRatio] || resMap['16:9'])[pl.quality] || '1280x720';
    const vb  = bitrateMap[pl.quality] || '3000k';
    const rtmp = `${pl.rtmpUrl}/${pl.streamKey}`;

    return [
      '-re', '-i', videoPath,
      '-vf', `scale=${res},setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast',
      '-b:v', vb, '-maxrate', vb, '-bufsize', `${parseInt(vb) * 2}k`,
      '-pix_fmt', 'yuv420p', '-g', '60',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '44100',
      '-f', 'flv', rtmp,
    ];
  }
}

module.exports = new PlaylistManager();
