/**
 * F11: YouTube Data API v3 Integration
 * OAuth2 PKCE flow safe for Electron desktop apps.
 */
'use strict';

const http  = require('http');
const https = require('https');
const fs    = require('fs');
const path  = require('path');
const { shell } = require('electron');

const OAUTH_PORT     = 42813;
const REDIRECT_URI   = `http://localhost:${OAUTH_PORT}/oauth2callback`;
const TOKEN_FILE     = 'yt-tokens.json';
const SCOPES         = [
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/youtube.upload',
].join(' ');

// ─────────────────────────────────────────────
// OAuth2 helpers
// ─────────────────────────────────────────────

function generateCodeVerifier() {
  const arr = new Uint8Array(32);
  for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  return Buffer.from(arr).toString('base64url');
}

async function generateCodeChallenge(verifier) {
  const { createHash } = require('crypto');
  return createHash('sha256').update(verifier).digest('base64url');
}

/**
 * Start OAuth2 PKCE flow. Opens browser, waits for redirect.
 * @returns {Promise<{access_token, refresh_token, expires_in}>}
 */
async function startOAuthFlow(clientId, clientSecret) {
  const verifier   = generateCodeVerifier();
  const challenge  = await generateCodeChallenge(verifier);

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', SCOPES);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');

  // Open browser
  shell.openExternal(authUrl.toString());

  // Wait for redirect
  const code = await _waitForCode();

  // Exchange code for tokens
  return await _exchangeCode(code, verifier, clientId, clientSecret);
}

function _waitForCode() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, `http://localhost:${OAUTH_PORT}`);
      const code = url.searchParams.get('code');
      const error = url.searchParams.get('error');

      res.writeHead(200, { 'Content-Type': 'text/html' });
      if (code) {
        res.end('<html><body><h2>✅ Autentikasi berhasil! Tutup tab ini dan kembali ke Tubelive.</h2></body></html>');
        server.close();
        resolve(code);
      } else {
        res.end('<html><body><h2>❌ Autentikasi gagal: ' + (error || 'unknown') + '</h2></body></html>');
        server.close();
        reject(new Error(error || 'OAuth cancelled'));
      }
    });

    server.listen(OAUTH_PORT);
    server.on('error', reject);

    // Timeout after 5 minutes
    setTimeout(() => { server.close(); reject(new Error('OAuth timeout')); }, 300_000);
  });
}

async function _exchangeCode(code, verifier, clientId, clientSecret) {
  const body = new URLSearchParams({
    code, client_id: clientId, client_secret: clientSecret,
    redirect_uri: REDIRECT_URI, grant_type: 'authorization_code',
    code_verifier: verifier,
  }).toString();

  return _httpsPost('oauth2.googleapis.com', '/token', body, {
    'Content-Type': 'application/x-www-form-urlencoded',
  });
}

async function refreshAccessToken(refreshToken, clientId, clientSecret) {
  const body = new URLSearchParams({
    refresh_token: refreshToken, client_id: clientId,
    client_secret: clientSecret, grant_type: 'refresh_token',
  }).toString();

  return _httpsPost('oauth2.googleapis.com', '/token', body, {
    'Content-Type': 'application/x-www-form-urlencoded',
  });
}

function saveTokens(tokens, filePath) {
  tokens._savedAt = Date.now();
  fs.writeFileSync(filePath, JSON.stringify(tokens, null, 2));
}

function loadTokens(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return null; }
}

// ─────────────────────────────────────────────
// YouTube API calls
// ─────────────────────────────────────────────

async function createBroadcast(accessToken, { title, description = '', scheduledStartTime, privacyStatus = 'public' }) {
  const body = JSON.stringify({
    snippet: { title, description, scheduledStartTime: scheduledStartTime || new Date(Date.now() + 60000).toISOString() },
    status:  { privacyStatus },
    contentDetails: { enableAutoStart: true, enableAutoStop: true, recordFromStart: true },
  });

  const data = await _ytApi(accessToken, 'POST', '/youtube/v3/liveBroadcasts?part=snippet,status,contentDetails', body);
  return { broadcastId: data.id, ...data };
}

async function createStream(accessToken, { title, resolution = '1080p' }) {
  // FIX BUG-04: YouTube API only accepts: 240p, 360p, 480p, 720p, 1080p, 1440p, 2160p
  // Map app quality labels to valid API values
  const resolutionMap = { '480p': '480p', '720p': '720p', '1080p': '1080p', '4K': '2160p' };
  const apiResolution = resolutionMap[resolution] || resolution;
  const frameRateMap  = { '480p': 30, '720p': 30, '1080p': 30, '4K': 30, '2160p': 30 };
  const body = JSON.stringify({
    snippet: { title },
    cdn: {
      frameRate:       `${frameRateMap[resolution] || 30}fps`,
      ingestionType:   'rtmp',
      resolution:      apiResolution,
    },
  });

  const data = await _ytApi(accessToken, 'POST', '/youtube/v3/liveStreams?part=snippet,cdn', body);
  const ingestion = data.cdn?.ingestionInfo;
  return {
    streamId:         data.id,
    ingestionAddress: ingestion?.ingestionAddress,
    streamName:       ingestion?.streamName, // this is the stream key
  };
}

async function bindBroadcastToStream(accessToken, broadcastId, streamId) {
  return _ytApi(accessToken, 'POST', `/youtube/v3/liveBroadcasts/bind?id=${broadcastId}&streamId=${streamId}&part=id,contentDetails`, '{}');
}

async function transitionBroadcast(accessToken, broadcastId, status) {
  return _ytApi(accessToken, 'POST', `/youtube/v3/liveBroadcasts/transition?broadcastStatus=${status}&id=${broadcastId}&part=status`, '{}');
}

async function getBroadcasts(accessToken, broadcastStatus = 'upcoming') {
  const data = await _ytApi(accessToken, 'GET', `/youtube/v3/liveBroadcasts?part=snippet,status,contentDetails&broadcastStatus=${broadcastStatus}&maxResults=20`);
  return data.items || [];
}

/**
 * F31: Get live viewer count for a broadcast video ID.
 * @param {string} accessToken
 * @param {string} videoId
 * @returns {{ viewers: number|null, videoId: string }}
 */
async function getViewerCount(accessToken, videoId) {
  const data = await _ytApi(
    accessToken, 'GET',
    `/youtube/v3/videos?part=liveStreamingDetails,statistics&id=${videoId}`
  );
  const item = (data.items || [])[0];
  const viewers = item?.liveStreamingDetails?.concurrentViewers;
  return {
    videoId,
    viewers: viewers != null ? parseInt(viewers, 10) : null,
    activeLiveChatId: item?.liveStreamingDetails?.activeLiveChatId || null,
  };
}

/**
 * F31: Get active broadcast video ID from active live streams.
 * @param {string} accessToken
 * @returns {string|null} videoId
 */
async function getActiveBroadcastVideoId(accessToken) {
  const data = await _ytApi(
    accessToken, 'GET',
    `/youtube/v3/liveBroadcasts?part=snippet,status,liveStreamingDetails&broadcastStatus=active&maxResults=1`
  );
  const item = (data.items || [])[0];
  return item ? { videoId: item.id, title: item.snippet?.title, activeLiveChatId: item.liveStreamingDetails?.activeLiveChatId } : null;
}

async function setThumbnail(accessToken, videoId, imagePath) {
  const imageBuffer = fs.readFileSync(imagePath);
  const ext  = path.extname(imagePath).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : 'image/jpeg';

  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'www.googleapis.com',
      path:     `/upload/youtube/v3/thumbnails/set?videoId=${videoId}&uploadType=media`,
      method:   'POST',
      headers: {
        'Authorization':  `Bearer ${accessToken}`,
        'Content-Type':   mime,
        'Content-Length': imageBuffer.length,
      },
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve({ raw: data }); }
      });
    });
    req.on('error', reject);
    req.write(imageBuffer);
    req.end();
  });
}

// ─────────────────────────────────────────────
// HTTP helpers
// ─────────────────────────────────────────────

function _ytApi(accessToken, method, path, body = '') {
  return new Promise((resolve, reject) => {
    const headers = {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type':  'application/json',
      'Content-Length': Buffer.byteLength(body),
    };
    const options = { hostname: 'www.googleapis.com', path, method, headers };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) reject(new Error(parsed.error.message));
          else resolve(parsed);
        } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function _httpsPost(hostname, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname, path, method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(body) },
    };
    const req = https.request(opts, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = {
  startOAuthFlow, saveTokens, loadTokens, refreshAccessToken,
  createBroadcast, createStream, bindBroadcastToStream,
  setThumbnail, getBroadcasts, transitionBroadcast,
  getViewerCount, getActiveBroadcastVideoId,
  REDIRECT_URI,
};
