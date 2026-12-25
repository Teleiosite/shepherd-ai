/**
 * WhatsApp Group Management Module (Baileys Edition)
 * Handles group sync, member events, and group messaging
 */

const axios = require('axios');

let client = null;
let BACKEND_URL = '';
let CONNECTION_CODE = '';
let syncRetryCount = 0;
let pollingTimer = null;
let listenersAttached = false;

/**
 * Initialize group manager
 */
function initialize(waSocket, backendUrl, connectionCode) {
    client = waSocket;
    BACKEND_URL = backendUrl;
    CONNECTION_CODE = connectionCode;
    listenersAttached = false;

    console.log('✅ Group Manager initialized (Baileys)');

    try {
        setupEventListeners();
    } catch (e) {
        console.warn('⚠️ Group event listener setup warning:', e.message);
    }

    // Initial sync shortly after WhatsApp connects
    setTimeout(() => {
        syncGroups().catch(err => console.error('Initial group sync error:', err.message));
    }, 5000);
}

/**
 * Sync all groups with backend using Baileys groupFetchAllParticipating
 */
async function syncGroups() {
    try {
        if (!client || typeof client.groupFetchAllParticipating !== 'function') {
            throw new Error('WhatsApp bridge is not connected yet');
        }

        console.log('🔄 Syncing WhatsApp groups via Baileys...');
        const participating = await client.groupFetchAllParticipating();
        const groupList = Object.values(participating || {});

        console.log(`📊 Found ${groupList.length} groups in WhatsApp`);

        if (groupList.length === 0 && syncRetryCount < 2) {
            syncRetryCount++;
            console.log(`⚠️ No groups found yet. Retrying in 5s... (${syncRetryCount}/2)`);
            setTimeout(() => syncGroups(), 5000);
            return { synced: 0, new: 0, updated: 0 };
        }

        syncRetryCount = 0;

        const groupData = groupList.map(g => ({
            whatsapp_group_id: g.id,
            name: g.subject || 'Unnamed Group',
            description: g.desc || null,
            avatar_url: null,
            member_count: Array.isArray(g.participants) ? g.participants.length : (g.size || 0)
        }));

        if (groupData.length === 0) {
            console.log('📭 No groups to sync');
            return { synced: 0, new: 0, updated: 0 };
        }

        const response = await axios.post(
            `${BACKEND_URL}/api/groups/sync?code=${encodeURIComponent(CONNECTION_CODE)}`,
            { groups: groupData },
            { timeout: 20000 }
        );

        console.log(`✅ Synced ${response.data.synced} groups (${response.data.new} new, ${response.data.updated} updated)`);
        return response.data;
    } catch (error) {
        console.error('❌ Error syncing groups:', error.message);
        throw error;
    }
}

/**
 * Set up Baileys event listeners for group participant changes
 */
function setupEventListeners() {
    if (!client || !client.ev || listenersAttached) return;
    listenersAttached = true;

    client.ev.on('group-participants.update', async (event) => {
        try {
            const { id: groupId, participants, action } = event || {};
            console.log('👥 Group participant event:', action, groupId);

            if (action === 'add' && Array.isArray(participants)) {
                for (const memberId of participants) {
                    await handleMemberJoined(groupId, memberId);
                }
            }
        } catch (error) {
            console.error('❌ Error handling participant change:', error.message);
        }
    });

    console.log('👂 Group event listeners set up (Baileys)');
}

/**
 * Handle a new member joining a group
 */
async function handleMemberJoined(groupId, memberId) {
    try {
        console.log(`🆕 New member ${memberId} joined group ${groupId}`);
        const phone = String(memberId).replace('@s.whatsapp.net', '').replace('@c.us', '').replace('@lid', '').split(':')[0];

        const response = await axios.post(
            `${BACKEND_URL}/api/groups/${encodeURIComponent(groupId)}/members/joined?code=${encodeURIComponent(CONNECTION_CODE)}`,
            {
                whatsapp_id: memberId,
                name: phone || 'Unknown',
                phone: phone,
                joined_at: new Date().toISOString()
            },
            { timeout: 10000 }
        );

        console.log(`✅ Backend notified: ${response.data.contact_created ? 'Contact created' : 'Existing contact'}`);
    } catch (error) {
        console.error('❌ Error handling member joined:', error.message);
    }
}

/**
 * Process welcome queue (send welcome messages to new members)
 */
async function processWelcomeQueue() {
    if (!client || !CONNECTION_CODE) return;
    try {
        const { data: welcomes } = await axios.get(
            `${BACKEND_URL}/api/groups/welcome-queue?code=${encodeURIComponent(CONNECTION_CODE)}`,
            { timeout: 10000 }
        );

        if (!Array.isArray(welcomes) || welcomes.length === 0) return;
        console.log(`📬 Processing ${welcomes.length} welcome messages`);

        for (const welcome of welcomes) {
            try {
                let chatId = welcome.phone.includes('@')
                    ? welcome.phone
                    : `${String(welcome.phone).replace(/\D/g, '')}@s.whatsapp.net`;

                await client.sendMessage(chatId, { text: welcome.message });
                console.log(`✅ Sent welcome to ${welcome.phone} (${welcome.group_name})`);

                await axios.post(
                    `${BACKEND_URL}/api/groups/welcome-queue/${welcome.id}/sent?code=${encodeURIComponent(CONNECTION_CODE)}`,
                    {},
                    { timeout: 10000 }
                );

                await new Promise(resolve => setTimeout(resolve, 3000));
            } catch (error) {
                console.error(`❌ Error sending welcome to ${welcome.phone}:`, error.message);
            }
        }
    } catch (error) {
        if (error.response?.status !== 404) {
            console.error('❌ Error processing welcome queue:', error.message);
        }
    }
}

/**
 * Process pending group messages (broadcasts)
 */
async function processGroupMessages() {
    if (!client || !CONNECTION_CODE) return;
    try {
        const { data: messages } = await axios.get(
            `${BACKEND_URL}/api/groups/messages/pending?code=${encodeURIComponent(CONNECTION_CODE)}`,
            { timeout: 10000 }
        );

        if (!Array.isArray(messages) || messages.length === 0) return;
        console.log(`📤 Processing ${messages.length} group messages`);

        for (const msg of messages) {
            try {
                const groupJid = msg.group_id.includes('@') ? msg.group_id : `${msg.group_id}@g.us`;
                await client.sendMessage(groupJid, { text: msg.content });

                console.log(`✅ Sent message to group ${groupJid}`);

                await axios.post(
                    `${BACKEND_URL}/api/groups/messages/${msg.id}/status?code=${encodeURIComponent(CONNECTION_CODE)}`,
                    { status: 'sent', sent_at: new Date().toISOString() },
                    { timeout: 10000 }
                );

                await new Promise(resolve => setTimeout(resolve, 3000));
            } catch (error) {
                console.error(`❌ Error sending group message:`, error.message);
                try {
                    await axios.post(
                        `${BACKEND_URL}/api/groups/messages/${msg.id}/status?code=${encodeURIComponent(CONNECTION_CODE)}`,
                        { status: 'failed', error_message: error.message },
                        { timeout: 10000 }
                    );
                } catch {}
            }
        }
    } catch (error) {
        if (error.response?.status !== 404) {
            console.error('❌ Error processing group messages:', error.message);
        }
    }
}

/**
 * Start polling for group-related tasks
 */
function startPolling(intervalMs = 10000) {
    console.log(`🔄 Starting group polling (every ${intervalMs / 1000}s)`);
    if (pollingTimer) clearInterval(pollingTimer);
    pollingTimer = setInterval(async () => {
        await processWelcomeQueue();
        await processGroupMessages();
    }, intervalMs);
}

module.exports = {
    initialize,
    syncGroups,
    processWelcomeQueue,
    processGroupMessages,
    startPolling
};
