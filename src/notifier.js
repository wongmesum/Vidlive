/**
 * F12: Notifier — Telegram Bot + Discord Webhook notifications
 */
'use strict';

const https = require('https');

// ─────────────────────────────────────────────
// Telegram
// ─────────────────────────────────────────────

async function sendTelegram(token, chatId, message) {
  if (!token || !chatId) return { success: false, error: 'Missing token or chatId' };
  try {
    const body = JSON.stringify({ chat_id: chatId, text: message, parse_mode: 'HTML' });
    const res  = await _post(`api.telegram.org`, `/bot${token}/sendMessage`, body);
    return res.ok ? { success: true } : { success: false, error: res.description };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function testTelegram(token, chatId) {
  return sendTelegram(token, chatId,
    '✅ <b>Tubelive Notifikasi Aktif!</b>\nKoneksi Telegram berhasil dikonfigurasi.'
  );
}

// ─────────────────────────────────────────────
// Discord
// ─────────────────────────────────────────────

async function sendDiscord(webhookUrl, message, embed = null) {
  if (!webhookUrl) return { success: false, error: 'Missing webhook URL' };
  try {
    const payload = embed
      ? { embeds: [embed] }
      : { content: message };
    const body = JSON.stringify(payload);
    const url  = new URL(webhookUrl);
    const res  = await _post(url.hostname, url.pathname + url.search, body);
    return { success: true, data: res };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function testDiscord(webhookUrl) {
  const embed = {
    title:       '✅ Tubelive Notifikasi Aktif',
    description: 'Koneksi Discord berhasil dikonfigurasi.',
    color:       0x2563eb,
    timestamp:   new Date().toISOString(),
    footer:      { text: 'Tubelive v4.0 by PBMjayabaru' },
  };
  return sendDiscord(webhookUrl, null, embed);
}

// ─────────────────────────────────────────────
// Embed builders
// ─────────────────────────────────────────────

function buildStreamStartEmbed(info = {}) {
  return {
    title:       `🔴 LIVE: ${info.title || 'Stream Dimulai'}`,
    description: info.description || 'Stream baru saja dimulai.',
    color:       0xff0000,
    fields: [
      { name: '📺 Channel', value: info.channelName || '-', inline: true },
      { name: '🎬 Kualitas', value: info.quality    || '-', inline: true },
      { name: '📐 Ratio',   value: info.aspectRatio || '-', inline: true },
    ],
    timestamp: new Date().toISOString(),
    footer: { text: 'Tubelive v4.0 by PBMjayabaru' },
  };
}

function buildStreamEndEmbed(info = {}) {
  const duration = info.durationSecs
    ? `${Math.floor(info.durationSecs / 60)} menit ${info.durationSecs % 60} detik`
    : '-';
  return {
    title:       `⏹ Stream Selesai: ${info.title || 'Stream'}`,
    description: `Stream telah dihentikan.`,
    color:       0x6b7280,
    fields: [
      { name: '📺 Channel',  value: info.channelName || '-', inline: true },
      { name: '⏱ Durasi',   value: duration,                 inline: true },
      { name: '📊 Status',   value: info.status || 'stopped', inline: true },
    ],
    timestamp: new Date().toISOString(),
    footer: { text: 'Tubelive v4.0 by PBMjayabaru' },
  };
}

function buildStreamErrorEmbed(info = {}) {
  return {
    title:       `❌ Stream Error: ${info.title || 'Stream'}`,
    description: `Error terjadi saat streaming.`,
    color:       0xdc2626,
    fields: [
      { name: '📺 Channel', value: info.channelName || '-', inline: true },
      { name: '💥 Error',   value: info.error || 'Unknown error', inline: false },
    ],
    timestamp: new Date().toISOString(),
    footer: { text: 'Tubelive v4.0 by PBMjayabaru' },
  };
}

// ─────────────────────────────────────────────
// HTTP helper
// ─────────────────────────────────────────────

function _post(hostname, path, body) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname, path, method: 'POST',
      headers: {
        'Content-Type':   'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch { resolve({ raw: data, status: res.statusCode }); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

module.exports = {
  sendTelegram, testTelegram,
  sendDiscord, testDiscord,
  buildStreamStartEmbed, buildStreamEndEmbed, buildStreamErrorEmbed,
};
