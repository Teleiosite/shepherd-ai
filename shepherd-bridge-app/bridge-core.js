// Shepherd AI WhatsApp Bridge - Baileys Edition (No Chrome Required)
const { default: makeWASocket, DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion, downloadMediaMessage } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const QRCode = require('qrcode');
const express = require('express');
const cors = require('cors');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const os = require('os');
const axios = require('axios');
const pino = require('pino');
const polling = require('./bridge-polling');

// ─── Global error guards ────────────────────────────────────────
process.on('uncaughtException', (err) => {
  console.error('[Bridge] Uncaught Exception:', err.message || err);
  bridgeLog('UNCAUGHT_EXCEPTION', err.stack || err.message || String(err));
});
process.on('unhandledRejection', (reason) => {
  console.error('[Bridge] Unhandled Rejection:', reason?.message || reason);
  bridgeLog('UNHANDLED_REJECTION', reason?.stack || reason?.message || String(reason));
});

const BACKEND_URL = 'https://shepherd-ai-backend.onrender.com';
const PORT = 3001;
const WS_PORT = 3002;
const TOKENS_DIR = path.join(__dirname, 'tokens');
const AUTH_STATE_DIR = path.join(TOKENS_DIR, 'auth_state');
const LOG_FILE = path.join(TOKENS_DIR, 'bridge.log');
const LID_MAP_FILE = path.join(TOKENS_DIR, 'lid_map.json');

function bridgeLog(...args) {
  try {
    if (!fs.existsSync(TOKENS_DIR)) fs.mkdirSync(TOKENS_DIR, { recursive: true });
    const msg = args.map(a => {
      if (typeof a === 'string') return a;
      if (a instanceof Error) return `${a.message}`;
      try { return JSON.stringify(a); } catch { return String(a); }
    }).join(' ');
    const line = `[${new Date().toISOString()}] ${msg}\n`;
    fs.appendFileSync(LOG_FILE, line);
    // Keep log bounded (~250KB)
    try {
      const stat = fs.statSync(LOG_FILE);
      if (stat.size > 256 * 1024) {
        const content = fs.readFileSync(LOG_FILE, 'utf8');
        fs.writeFileSync(LOG_FILE, content.slice(-128 * 1024));
      }
    } catch {}
  } catch {}
}

// Persistent LID -> phone mapping cache (for Baileys 6.6.0 which strips sender_pn on decode)
let lidToPhoneMap = {};
try {
  if (fs.existsSync(LID_MAP_FILE)) {
    lidToPhoneMap = JSON.parse(fs.readFileSync(LID_MAP_FILE, 'utf8')) || {};
  }
} catch {}

function saveLidMapping(lid, pnJid) {
  if (!lid || !pnJid) return;
  const lidKey = String(lid).split('@')[0].split(':')[0].replace(/\D/g, '');
  const pnDigits = String(pnJid).split('@')[0].split(':')[0].replace(/\D/g, '');
  if (!lidKey || !pnDigits || pnDigits.length < 7) return;
  if (String(lid).includes('@lid') && !String(pnJid).includes('@lid')) {
    if (lidToPhoneMap[lidKey] !== pnDigits) {
      lidToPhoneMap[lidKey] = pnDigits;
      try {
        if (!fs.existsSync(TOKENS_DIR)) fs.mkdirSync(TOKENS_DIR, { recursive: true });
        fs.writeFileSync(LID_MAP_FILE, JSON.stringify(lidToPhoneMap, null, 2));
      } catch {}
      bridgeLog('LID_MAP', `${lidKey} -> ${pnDigits}`);
    }
  }
}

function lookupPhoneForLid(lid) {
  const lidKey = String(lid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return lidKey ? lidToPhoneMap[lidKey] || null : null;
}

// Deduplicate processed incoming/outgoing message IDs
const processedMsgIds = new Set();
function markMsgProcessed(id) {
  if (!id) return false;
  if (processedMsgIds.has(id)) return true;
  processedMsgIds.add(id);
  setTimeout(() => processedMsgIds.delete(id), 300000);
  return false;
}

// Safe logger compatible with any Baileys/pino version
function createBaileysLogger() {
  const loggerObj = {
    level: 'warn',
    trace() {},
    debug() {},
    info() {},
    warn(obj, msg) {
      if (typeof obj === 'string') bridgeLog('BAILEYS_WARN', obj);
      else bridgeLog('BAILEYS_WARN', msg || '', obj?.err?.message || obj?.message || obj || '');
    },
    error(obj, msg) {
      if (typeof obj === 'string') bridgeLog('BAILEYS_ERR', obj);
      else bridgeLog('BAILEYS_ERR', msg || '', obj?.err?.message || obj?.message || obj?.key || obj || '');
    },
    fatal(obj, msg) {
      bridgeLog('BAILEYS_FATAL', msg || '', obj?.err?.message || obj || '');
    },
    child() { return loggerObj; }
  };
  return loggerObj;
}

let latestQR = null;
let bridgeStatus = 'initializing';
let waSocket = null;
let connectionCode = null;
let reconnectAttempts = 0;
let isConnecting = false;
let flushTimer = null;
let msgFlushTimeout = null;

function forceFlushEvents(reason) {
  try {
    if (waSocket?.ev && typeof waSocket.ev.flush === 'function') {
      const flushed = waSocket.ev.flush(true);
      if (flushed && reason) {
        bridgeLog('EV_FLUSH', reason);
      }
    }
  } catch (e) {}
}

// Track message IDs sent by Shepherd AI (via /api/send or bridge-polling) so fromMe doesn't duplicate them
const sentByBridgeIds = new Set();
function trackSentMessageId(id) {
  if (!id) return;
  sentByBridgeIds.add(id);
  setTimeout(() => sentByBridgeIds.delete(id), 120000);
}

// ─── Express ───────────────────────────────────────────────────
const app = express();
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// ─── WebSocket Server ──────────────────────────────────────────
const wss = new WebSocket.Server({ port: WS_PORT });
const wsClients = new Set();
wss.on('connection', (ws) => {
  wsClients.add(ws);
  ws.send(JSON.stringify({ type: 'status', status: bridgeStatus, qr: latestQR }));
  ws.on('close', () => wsClients.delete(ws));
  ws.on('error', () => wsClients.delete(ws));
});
wss.on('error', (err) => console.warn('[WS] Server error:', err.message));

function broadcastToClients(data) {
  const message = JSON.stringify(data);
  wsClients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) client.send(message);
  });
}

// ─── Baileys Connection ────────────────────────────────────────
async function connectToWhatsApp(code) {
  if (isConnecting) {
    console.log('[Bridge] Connection already in progress, skipping duplicate connect');
    return;
  }
  isConnecting = true;
  connectionCode = code || connectionCode || process.env.CONNECTION_CODE;
  reconnectAttempts++;
  console.log(`[Bridge] Connecting to WhatsApp... (attempt ${reconnectAttempts})`);
  bridgeStatus = 'connecting';
  broadcastToClients({ type: 'status', status: 'connecting' });

  let state, saveCreds;
  try {
    if (waSocket) {
      try {
        waSocket.ev.removeAllListeners();
        waSocket.end(undefined);
      } catch (e) {}
      waSocket = null;
    }

    // Ensure auth state directory exists
    if (!fs.existsSync(AUTH_STATE_DIR)) {
      fs.mkdirSync(AUTH_STATE_DIR, { recursive: true });
    }

    const authResult = await useMultiFileAuthState(AUTH_STATE_DIR);
    state = authResult.state;
    saveCreds = authResult.saveCreds;

    // Race version fetch with a 2.5s timeout so QR appears fast
    let baileysVersion = [2, 3000, 1043857760];
    try {
      const fetched = await Promise.race([
        fetchLatestBaileysVersion(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Version fetch timeout')), 2500))
      ]);
      if (fetched?.version) {
        baileysVersion = fetched.version;
        console.log('[Bridge] Using Baileys version:', baileysVersion.join('.'));
      }
    } catch (e) {
      console.log('[Bridge] Using fast fallback Baileys version:', baileysVersion.join('.'));
    }

    // File-logging safe logger so we can diagnose any decryption/protocol warnings
    const logger = createBaileysLogger();
    bridgeLog('CONNECTING', `attempt=${reconnectAttempts} code=${connectionCode} version=${baileysVersion.join('.')}`);

    waSocket = makeWASocket({
      version: baileysVersion,
      auth: state,
      logger,
      printQRInTerminal: false,
      browser: ['Shepherd AI', 'Chrome', '120.0.0'],
      connectTimeoutMs: 30000,
      defaultQueryTimeoutMs: 30000,
      keepAliveIntervalMs: 25000,
      retryRequestDelayMs: 1500,
      maxMsgRetryCount: 3,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      fireInitQueries: false,
    });
  } finally {
    isConnecting = false;
  }

  // Capture raw WhatsApp message stanzas to log delivery & cache LID -> phone mappings
  if (waSocket.ws && typeof waSocket.ws.on === 'function') {
    waSocket.ws.on('CB:message', (node) => {
      try {
        const a = node?.attrs || {};
        if (a.from && a.sender_pn) saveLidMapping(a.from, a.sender_pn);
        if (a.sender_lid && a.sender_pn) saveLidMapping(a.sender_lid, a.sender_pn);
        if (a.participant && a.participant_pn) saveLidMapping(a.participant, a.participant_pn);
        if (a.recipient && a.recipient_pn) saveLidMapping(a.recipient, a.recipient_pn);
        if (a.from && a.from.includes('@s.whatsapp.net') && a.sender_lid) saveLidMapping(a.sender_lid, a.from);
        if (a.from !== 'status@broadcast' && !String(a.from || '').endsWith('@g.us')) {
          bridgeLog('RAW_CB_MSG', {
            id: a.id, from: a.from, recipient: a.recipient, sender_pn: a.sender_pn,
            recipient_pn: a.recipient_pn, participant: a.participant, notify: a.notify,
            offline: a.offline, type: a.type, category: a.category, t: a.t
          });
          // Force-flush Baileys event buffer shortly after message stanza arrives
          // (fixes Baileys 6.6.0 stalling indefinitely when creds.myAppStateKeyId is empty)
          if (msgFlushTimeout) clearTimeout(msgFlushTimeout);
          msgFlushTimeout = setTimeout(() => forceFlushEvents('after_cb_message'), 450);
        }
      } catch (e) {}
    });
  }

  waSocket.ev.on('chats.phoneNumberShare', ({ lid, jid }) => {
    saveLidMapping(lid, jid);
  });

  waSocket.ev.on('contacts.upsert', (contacts) => {
    for (const c of contacts || []) {
      if (c?.lid && c?.id) saveLidMapping(c.lid, c.id);
    }
  });

  waSocket.ev.on('contacts.update', (updates) => {
    for (const c of updates || []) {
      if (c?.lid && c?.id) saveLidMapping(c.lid, c.id);
    }
  });

  // Save credentials on update
  waSocket.ev.on('creds.update', saveCreds);

  // Connection state changes
  waSocket.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr, receivedPendingNotifications } = update;

    if (receivedPendingNotifications) {
      setTimeout(() => forceFlushEvents('pending_notifications'), 300);
    }

    if (qr) {
      console.log('[Bridge] QR code received! Generating image...');
      try {
        const qrPng = await QRCode.toDataURL(qr, {
          width: 300,
          margin: 2,
          color: { dark: '#128C7E', light: '#FFFFFF' }
        });
        latestQR = qrPng;
        bridgeStatus = 'qr_ready';
        broadcastToClients({ type: 'qr', qr: qrPng, status: 'qr_ready' });

        // Also write QR dataURL to tokens/last_qr.txt for reliable disk reading
        try {
          const qrFile = path.join(__dirname, 'tokens', 'last_qr.txt');
          fs.writeFileSync(qrFile, qrPng, 'utf8');
        } catch (err) {}

        console.log('[Bridge] QR image ready for display');
      } catch (err) {
        console.error('[Bridge] QR generation error:', err.message);
      }
    }

    if (connection === 'open') {
      console.log('[Bridge] WhatsApp connected!');
      bridgeLog('CONNECTED', `me=${waSocket?.user?.id || 'unknown'} code=${connectionCode}`);
      latestQR = null;
      bridgeStatus = 'connected';
      reconnectAttempts = 0;
      broadcastToClients({ type: 'status', status: 'connected' });

      // Clean up last_qr.txt
      try {
        const qrFile = path.join(__dirname, 'tokens', 'last_qr.txt');
        if (fs.existsSync(qrFile)) fs.unlinkSync(qrFile);
      } catch (e) {}

      // Start message polling
      polling.initPolling(waSocket, () => bridgeStatus, trackSentMessageId);
      polling.startPolling(connectionCode);
      console.log('[Bridge] Message polling started');

      // Periodically force-flush Baileys event buffer so incoming messages are never stuck
      // when creds.myAppStateKeyId is empty in Baileys 6.6.0
      if (flushTimer) clearInterval(flushTimer);
      setTimeout(() => forceFlushEvents('after_open'), 800);
      flushTimer = setInterval(() => {
        if (bridgeStatus === 'connected') forceFlushEvents();
      }, 2000);
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const isRegistered = state?.creds?.registered;

      console.log(`[Bridge] Connection closed. Status: ${statusCode}, registered: ${isRegistered}`);
      bridgeLog('CLOSED', `statusCode=${statusCode} registered=${isRegistered} err=${lastDisconnect?.error?.message || ''}`);
      bridgeStatus = 'disconnected';
      broadcastToClients({ type: 'status', status: 'disconnected', code: statusCode });

      if (!isRegistered) {
        // While pairing, QR code expires or disconnects every 20-30s. Reconnect immediately to generate fresh QR!
        console.log('[Bridge] Pairing in progress - reconnecting for fresh QR in 1.5s...');
        bridgeStatus = 'connecting';
        setTimeout(() => connectToWhatsApp(connectionCode), 1500);
      } else if (
        statusCode === DisconnectReason.loggedOut ||
        statusCode === DisconnectReason.badSession ||
        statusCode === DisconnectReason.forbidden ||
        reconnectAttempts >= 3
      ) {
        // Stale or logged-out session: clear auth state and immediately reconnect to produce a fresh QR
        console.log('[Bridge] Session invalid/logged out. Clearing auth state and generating fresh QR...');
        clearAuthState();
        reconnectAttempts = 0;
        bridgeStatus = 'connecting';
        broadcastToClients({ type: 'status', status: 'connecting' });
        setTimeout(() => connectToWhatsApp(connectionCode), 1500);
      } else {
        const delay = Math.min(reconnectAttempts * 3000, 15000);
        console.log(`[Bridge] Reconnecting in ${delay}ms...`);
        setTimeout(() => connectToWhatsApp(connectionCode), delay);
      }
    }
  });

  // Incoming & outgoing (fromMe) messages
  waSocket.ev.on('messages.upsert', async ({ messages, type }) => {
    bridgeLog('UPSERT', `type=${type} count=${messages?.length || 0}`);
    const nowSec = Math.floor(Date.now() / 1000);

    for (const msg of messages) {
      const remoteJid = msg.key?.remoteJid;
      const rawMsgId = msg.key?.id;
      const msgTs = Number(msg.messageTimestamp || nowSec);
      const stubType = msg.messageStubType;
      const stubParams = msg.messageStubParameters;
      const rawKeys = msg.message ? Object.keys(msg.message) : [];

      if (!remoteJid || remoteJid === 'status@broadcast') continue;
      if (remoteJid.endsWith('@g.us')) continue; // skip groups

      bridgeLog('UPSERT_MSG', {
        type, id: rawMsgId, remoteJid, fromMe: Boolean(msg.key?.fromMe),
        ts: msgTs, ageSec: nowSec - msgTs, keys: rawKeys,
        stubType, stubParams, pushName: msg.pushName || null
      });

      // Accept real-time 'notify' messages and recent 'append' messages (within 10 min)
      if (type !== 'notify') {
        if (type === 'append' && Math.abs(nowSec - msgTs) <= 600) {
          bridgeLog('APPEND_ACCEPTED', `id=${rawMsgId} ageSec=${nowSec - msgTs}`);
        } else {
          continue;
        }
      }

      if (rawMsgId && markMsgProcessed(rawMsgId)) {
        bridgeLog('SKIP_DUP', `id=${rawMsgId}`);
        continue;
      }

      const isFromMe = Boolean(msg.key.fromMe);
      if (isFromMe && rawMsgId && sentByBridgeIds.has(rawMsgId)) {
        // Already sent by Shepherd AI via bridge — skip echo
        bridgeLog('SKIP_ECHO', `id=${rawMsgId}`);
        continue;
      }

      // Resolve real phone number (handle @lid multi-device JIDs via live cache, Baileys API, or auth_state)
      let altJid = msg.key.remoteJidAlt || msg.key.senderPn || '';
      if (!altJid && remoteJid.endsWith('@lid')) {
        const cachedPn = lookupPhoneForLid(remoteJid);
        if (cachedPn) altJid = `${cachedPn}@s.whatsapp.net`;
      }
      if (!altJid && remoteJid.endsWith('@lid')) {
        try {
          if (waSocket.signalRepository?.lidMapping?.getPNForLID) {
            const pn = await waSocket.signalRepository.lidMapping.getPNForLID(remoteJid);
            if (pn) altJid = pn.includes('@') ? pn : `${pn}@s.whatsapp.net`;
          }
          if (!altJid) {
            const lidNum = remoteJid.split('@')[0].split(':')[0];
            const mapFile = path.join(AUTH_STATE_DIR, `lid-mapping-${lidNum}_reverse.json`);
            if (fs.existsSync(mapFile)) {
              const mapped = JSON.parse(fs.readFileSync(mapFile, 'utf8'));
              if (mapped) altJid = `${String(mapped).replace(/\D/g, '')}@s.whatsapp.net`;
            }
          }
        } catch (lidErr) {}
      }

      const rawPhoneSource = remoteJid.endsWith('@lid') && altJid ? altJid : remoteJid;
      let phone = rawPhoneSource
        .replace('@s.whatsapp.net', '')
        .replace('@c.us', '')
        .replace('@lid', '')
        .split(':')[0]
        .replace(/\D/g, '');

      // Unwrap ephemeral / viewOnce / edited / deviceSent message containers
      let msgContent = msg.message;
      if (!msgContent) {
        bridgeLog('SKIP_EMPTY_MSG', `id=${rawMsgId} stubType=${stubType} stubParams=${JSON.stringify(stubParams)}`);
        continue;
      }
      if (msgContent.deviceSentMessage?.message) msgContent = msgContent.deviceSentMessage.message;
      if (msgContent.ephemeralMessage?.message) msgContent = msgContent.ephemeralMessage.message;
      if (msgContent.viewOnceMessage?.message) msgContent = msgContent.viewOnceMessage.message;
      if (msgContent.viewOnceMessageV2?.message) msgContent = msgContent.viewOnceMessageV2.message;
      if (msgContent.documentWithCaptionMessage?.message) msgContent = msgContent.documentWithCaptionMessage.message;
      if (msgContent.editedMessage?.message) msgContent = msgContent.editedMessage.message;
      if (msgContent.associatedChildMessage?.message) msgContent = msgContent.associatedChildMessage.message;

      // Ignore pure non-chat protocol/reaction events only when no message body/media is present
      const hasActualContent = Boolean(
        msgContent.conversation ||
        msgContent.extendedTextMessage?.text ||
        msgContent.imageMessage ||
        msgContent.videoMessage ||
        msgContent.audioMessage ||
        msgContent.documentMessage ||
        msgContent.buttonsResponseMessage?.selectedDisplayText ||
        msgContent.listResponseMessage?.title ||
        msgContent.stickerMessage
      );
      if (!hasActualContent) {
        bridgeLog('SKIP_NO_CONTENT', `id=${rawMsgId} unwrappedKeys=${JSON.stringify(Object.keys(msgContent))}`);
        continue;
      }

      let body = '';
      let mediaUrl = null;
      let mediaType = null;
      let mediaMime = null;
      let mediaDataBase64 = null;
      let mediaFilename = null;
      let isMedia = false;

      if (msgContent.conversation) {
        body = msgContent.conversation;
      } else if (msgContent.extendedTextMessage?.text) {
        body = msgContent.extendedTextMessage.text;
      } else if (msgContent.imageMessage) {
        body = msgContent.imageMessage.caption || '📷 Image';
        isMedia = true; mediaType = 'image';
        mediaMime = msgContent.imageMessage.mimetype || 'image/jpeg';
      } else if (msgContent.videoMessage) {
        body = msgContent.videoMessage.caption || '🎥 Video';
        isMedia = true; mediaType = 'video';
        mediaMime = msgContent.videoMessage.mimetype || 'video/mp4';
      } else if (msgContent.audioMessage) {
        body = '🎵 Audio';
        isMedia = true; mediaType = 'audio';
        mediaMime = msgContent.audioMessage.mimetype || 'audio/ogg; codecs=opus';
      } else if (msgContent.documentMessage) {
        mediaFilename = msgContent.documentMessage.fileName || 'document';
        body = mediaFilename;
        isMedia = true; mediaType = 'document';
        mediaMime = msgContent.documentMessage.mimetype || 'application/octet-stream';
      } else if (msgContent.buttonsResponseMessage?.selectedDisplayText) {
        body = msgContent.buttonsResponseMessage.selectedDisplayText;
      } else if (msgContent.listResponseMessage?.title) {
        body = msgContent.listResponseMessage.title;
      } else if (msgContent.stickerMessage) {
        body = '🏷️ Sticker';
      } else {
        continue;
      }

      // Download incoming media / voice note buffer (up to 4MB) so it plays & displays in Shepherd AI
      if (isMedia) {
        try {
          const mediaBuffer = await downloadMediaMessage(
            { key: msg.key, message: msgContent },
            'buffer',
            {},
            { logger: pino({ level: 'silent' }), reuploadRequest: waSocket.updateMediaMessage }
          );
          if (mediaBuffer && mediaBuffer.length > 0 && mediaBuffer.length <= 4 * 1024 * 1024) {
            mediaDataBase64 = mediaBuffer.toString('base64');
            mediaUrl = `data:${mediaMime};base64,${mediaDataBase64}`;
          }
        } catch (dlErr) {
          console.warn('[Bridge] Media download warning:', dlErr.message);
        }
      }

      const replyJid = (altJid && altJid.includes('@s.whatsapp.net')) ? altJid : remoteJid;
      const senderDisplayName = isFromMe ? null : (msg.pushName || null);
      console.log(`[Bridge] ${isFromMe ? 'Outgoing (phone)' : 'Incoming'} ${phone || remoteJid} (jid=${remoteJid}): ${body.substring(0, 50)}`);

      // Save to backend first so we get a persistent media URL & DB ID
      let savedMediaUrl = mediaUrl;
      try {
        const webhookRes = await axios.post(`${BACKEND_URL}/api/whatsapp/webhook`, {
          phone: phone || remoteJid,
          whatsapp_id: replyJid,
          content: body,
          contact_name: senderDisplayName,
          pushname: senderDisplayName,
          has_media: isMedia,
          media_type: mediaType,
          media_url: null,
          media_data: mediaDataBase64,
          media_mime: mediaMime,
          media_filename: mediaFilename,
          from_me: isFromMe,
          message_id: msg.key?.id || null,
          connection_code: connectionCode || process.env.CONNECTION_CODE || null
        }, { timeout: 25000 });
        if (webhookRes.data?.media_url) {
          savedMediaUrl = `${BACKEND_URL}${webhookRes.data.media_url}`;
        }
        try {
          fs.appendFileSync(
            path.join(__dirname, 'tokens', 'bridge.log'),
            `[${new Date().toISOString()}] OK ${isFromMe ? 'OUT' : 'IN'} phone=${phone} jid=${replyJid} contact=${webhookRes.data?.contact_id}\n`
          );
        } catch {}
      } catch (err) {
        console.error('[Bridge] Webhook error:', err.message);
        try {
          fs.appendFileSync(
            path.join(__dirname, 'tokens', 'bridge.log'),
            `[${new Date().toISOString()}] ERR ${err.message} ${err.response?.status || ''}\n`
          );
        } catch {}
      }

      broadcastToClients({
        type: 'incoming_message',
        from: replyJid,
        phone: phone || remoteJid,
        realPhone: phone || '',
        contactName: senderDisplayName,
        pushname: senderDisplayName,
        body,
        hasMedia: isMedia,
        mediaType,
        mediaUrl: savedMediaUrl,
        fromMe: isFromMe,
        timestamp: msg.messageTimestamp || Date.now() / 1000
      });
    }
  });
}

function clearAuthState() {
  try {
    if (fs.existsSync(AUTH_STATE_DIR)) {
      fs.rmSync(AUTH_STATE_DIR, { recursive: true, force: true });
    }
  } catch (e) {
    console.error('[Bridge] Error clearing auth state:', e.message);
  }
}

// ─── REST Endpoints ────────────────────────────────────────────
app.get('/api/status', (req, res) => {
  res.json({ status: bridgeStatus, wsPort: WS_PORT, code: connectionCode || null });
});

app.get('/api/logs', (req, res) => {
  try {
    if (!fs.existsSync(LOG_FILE)) return res.json({ lines: [] });
    const lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split('\n').slice(-100);
    res.json({ lines });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/qr', (req, res) => {
  res.json({ qr: latestQR, status: bridgeStatus });
});

app.post('/api/connect', async (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ success: false, error: 'code required' });
  connectionCode = code;
  if (bridgeStatus === 'connected' || bridgeStatus === 'qr_ready' || isConnecting) {
    return res.json({ success: true, status: bridgeStatus });
  }
  reconnectAttempts = 0;
  connectToWhatsApp(code).catch(err => console.error('[Bridge] Connect error:', err.message));
  res.json({ success: true });
});

app.post('/api/groups/sync-now', async (req, res) => {
  try {
    if (bridgeStatus !== 'connected' || !waSocket) {
      return res.status(503).json({ success: false, error: 'Bridge is not connected to WhatsApp yet' });
    }
    const groupManager = require('./group-manager');
    const result = await groupManager.syncGroups();
    res.json({ success: true, ...(result || {}) });
  } catch (err) {
    console.error('[Bridge] Group sync error:', err.message);
    res.status(500).json({ success: false, error: err.message || 'Group sync failed' });
  }
});

app.post('/api/disconnect', async (req, res) => {
  try {
    if (waSocket) await waSocket.logout();
    clearAuthState();
    bridgeStatus = 'disconnected';
    latestQR = null;
    res.json({ success: true });
  } catch (err) {
    res.json({ success: true });
  }
});

// Send text message
app.post('/api/send', async (req, res) => {
  const { phone, message, whatsappId } = req.body;

  if (bridgeStatus !== 'connected' || !waSocket) {
    return res.status(503).json({ success: false, error: 'Bridge not connected' });
  }

  try {
    let jid = whatsappId && whatsappId.includes('@')
      ? whatsappId
      : (() => {
          let p = phone.replace(/\D/g, '');
          if (p.startsWith('0')) p = '234' + p.substring(1);
          return p + '@s.whatsapp.net';
        })();

    console.log(`[Bridge] Sending to ${jid}: ${String(message).substring(0, 50)}`);
    const result = await waSocket.sendMessage(jid, { text: message });
    if (result?.key?.id) trackSentMessageId(result.key.id);
    console.log('[Bridge] Sent! ID:', result?.key?.id);
    res.json({ success: true, messageId: result?.key?.id });
  } catch (err) {
    console.error('[Bridge] Send error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send media
app.post('/api/sendMedia', async (req, res) => {
  const { phone, whatsappId, mediaType, mediaData, caption, filename } = req.body;

  if (bridgeStatus !== 'connected' || !waSocket) {
    return res.status(503).json({ success: false, error: 'Bridge not connected' });
  }
  if (!mediaData) return res.status(400).json({ success: false, error: 'mediaData required' });

  try {
    let jid = whatsappId && whatsappId.includes('@')
      ? whatsappId
      : (() => {
          let p = phone.replace(/\D/g, '');
          if (p.startsWith('0')) p = '234' + p.substring(1);
          return p + '@s.whatsapp.net';
        })();

    let pureBase64 = String(mediaData);
    if (pureBase64.startsWith('data:')) pureBase64 = pureBase64.split(',')[1] || '';
    pureBase64 = pureBase64.replace(/\s+/g, '');
    const buffer = Buffer.from(pureBase64, 'base64');

    let msgContent = {};
    const type = (mediaType || '').toLowerCase();
    if (type.includes('image')) {
      msgContent = { image: buffer, caption: caption || '' };
    } else if (type.includes('video')) {
      msgContent = { video: buffer, caption: caption || '' };
    } else if (type.includes('audio')) {
      msgContent = { audio: buffer, mimetype: 'audio/ogg; codecs=opus' };
    } else {
      msgContent = { document: buffer, fileName: filename || 'file', caption: caption || '' };
    }

    const result = await waSocket.sendMessage(jid, msgContent);
    console.log('[Bridge] Media sent! ID:', result?.key?.id);
    res.json({ success: true, messageId: result?.key?.id });
  } catch (err) {
    console.error('[Bridge] Media send error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Start Server ──────────────────────────────────────────────
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Bridge] REST API: http://localhost:${PORT}`);
  console.log(`[Bridge] WebSocket: ws://localhost:${WS_PORT}`);
  console.log('[Bridge] Ready! Waiting for connection code...');
  bridgeStatus = 'ready';
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.warn(`[Bridge] Port ${PORT} in use by another instance`);
  } else {
    console.error('[Bridge] Server error:', err);
  }
});

// Auto-connect if CONNECTION_CODE passed in env
if (process.env.CONNECTION_CODE) {
  console.log('[Bridge] Auto-connecting with CONNECTION_CODE from env:', process.env.CONNECTION_CODE);
  setTimeout(() => {
    connectToWhatsApp(process.env.CONNECTION_CODE).catch(err => {
      console.error('[Bridge] Auto-connect error:', err.message);
    });
  }, 500);
}
