// =================== MESSAGE POLLING ADDON ===================
// This file adds polling functionality to bridge-core.js
// Append this to the end of bridge-core.js OR require it separately

const axios = require('axios');
const groupManager = require('./group-manager');

const BACKEND_URL = 'https://shepherd-ai-backend.onrender.com';
let connectionCode = null;
let pollingInterval = null;
let clientSessionRef = null;
let bridgeStatusRef = null;
let trackSentIdRef = null;
let groupManagerInitialized = false;

// Track recently sent messages to prevent duplicates
const sentMessageIds = new Set();
const SENT_MESSAGE_TTL = 60000; // Keep in cache for 1 minute

// Initialize with references from bridge-core
function initPolling(session, statusGetter, trackSentId) {
    clientSessionRef = session;
    bridgeStatusRef = statusGetter;
    trackSentIdRef = trackSentId || null;
}

// Start polling for pending messages
function startMessagePolling(code) {
    connectionCode = code;
    console.log('🔄 Starting message polling with code:', code);

    // Initialize group manager safely (never block message polling)
    try {
        if (clientSessionRef && !groupManagerInitialized) {
            console.log('👥 Initializing Group Manager...');
            groupManager.initialize(clientSessionRef, BACKEND_URL, connectionCode);
            groupManager.startPolling(10000); // Poll every 10 seconds
            groupManagerInitialized = true;
        }
    } catch (groupErr) {
        console.error('⚠️ Group Manager init error (continuing message polling):', groupErr.message);
    }

    // Poll immediately
    setTimeout(() => pollPendingMessages(), 1500);

    // Then poll every 4 seconds
    if (pollingInterval) clearInterval(pollingInterval);
    pollingInterval = setInterval(pollPendingMessages, 4000);
}

async function pollPendingMessages() {
    if (!connectionCode || !clientSessionRef) {
        console.log('⏸️ Polling skipped - not ready');
        return;
    }

    try {
        console.log('🔍 Polling for pending messages...');
        // Fetch pending messages from backend
        const response = await axios.get(`${BACKEND_URL}/api/bridge/pending-messages`, {
            params: { code: connectionCode },
            timeout: 10000
        });

        console.log(`📊 Poll result: ${response.data.count} pending message(s)`);

        if (response.data.success && response.data.count > 0) {
            console.log(`📬 Found ${response.data.count} pending message(s)`);

            // Send each message
            for (const msg of response.data.messages) {
                await sendPendingMessage(msg);
            }
        }
    } catch (error) {
        if (error.code !== 'ECONNABORTED') {
            console.error('⚠️ Polling error:', error.message);
        }
    }
}

async function sendPendingMessage(msg) {
    try {
        // Check if we already sent this message recently (prevents duplicates)
        if (sentMessageIds.has(msg.id)) {
            console.log(`⏭️ Skipping duplicate message ${msg.id}`);
            return;
        }

        // Add to sent cache
        sentMessageIds.add(msg.id);
        setTimeout(() => sentMessageIds.delete(msg.id), SENT_MESSAGE_TTL);

        // Determine chat ID
        let chatId;
        if (msg.whatsapp_id && msg.whatsapp_id.includes('@')) {
            chatId = msg.whatsapp_id;
        } else {
            let cleanPhone = msg.phone.replace(/\D/g, '');  // Remove non-digits
            if (cleanPhone.startsWith('0')) {
                cleanPhone = '234' + cleanPhone.substring(1);
            }
            chatId = `${cleanPhone}@s.whatsapp.net`;
        }

        console.log(`📤 Sending queued message to ${chatId}...`);

        let result;

        // Check if message has media attachment
        if (msg.attachment_url && msg.attachment_type) {
            console.log(`📸 Sending ${msg.attachment_type} with caption...`);
            const mediaResp = await axios.get(msg.attachment_url, { responseType: 'arraybuffer', timeout: 20000 });
            const buffer = Buffer.from(mediaResp.data);
            const mType = String(msg.attachment_type).toLowerCase();
            let msgPayload;
            if (mType.includes('image')) {
                msgPayload = { image: buffer, caption: msg.content || '' };
            } else if (mType.includes('video')) {
                msgPayload = { video: buffer, caption: msg.content || '' };
            } else if (mType.includes('audio')) {
                msgPayload = { audio: buffer, mimetype: 'audio/ogg; codecs=opus' };
            } else {
                msgPayload = {
                    document: buffer,
                    fileName: `attachment.${mType.split('/')[1] || 'bin'}`,
                    caption: msg.content || ''
                };
            }
            result = await clientSessionRef.sendMessage(chatId, msgPayload);
        } else {
            // Send text via Baileys waSocket.sendMessage
            result = await clientSessionRef.sendMessage(chatId, { text: msg.content });
        }

        const sentMsgId = result?.key?.id || result?.id || null;
        if (sentMsgId && typeof trackSentIdRef === 'function') {
            trackSentIdRef(sentMsgId);
        }
        console.log('✅ Message sent successfully!', sentMsgId);

        // Update status in backend
        await axios.post(`${BACKEND_URL}/api/bridge/update-message-status`, {
            message_id: msg.id,
            status: 'sent',
            whatsapp_message_id: sentMsgId
        }, {
            params: { code: connectionCode }
        });

    } catch (error) {
        console.error(`❌ Failed to send message:`, error.message);

        // Update status as failed
        try {
            await axios.post(`${BACKEND_URL}/api/bridge/update-message-status`, {
                message_id: msg.id,
                status: 'failed',
                error: error.message
            }, {
                params: { code: connectionCode }
            });
        } catch (e) {
            console.error('Failed to update error status:', e.message);
        }
    }
}

module.exports = {
    startPolling: startMessagePolling,
    initPolling: initPolling
};
