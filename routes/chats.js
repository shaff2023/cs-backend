const express = require('express');
const db = require('../config/database');
const { authenticate, authenticateAdmin } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');
const socketConfig = require('../config/socket');

const router = express.Router();

// Create new chat (user or guest)
router.post('/', authenticate, async (req, res) => {
  try {
    const { category = 'others' } = req.body;
    const sessionId = uuidv4();
    const userId = req.user?.id || null;

    const [result] = await db.execute(
      'INSERT INTO chats (user_id, session_id, category, status) VALUES (?, ?, ?, ?)',
      [userId, sessionId, category, 'open']
    );

    const chatId = result.insertId;

    // Get category display name from database
    const [categoryData] = await db.execute('SELECT display_name FROM categories WHERE name = ?', [category]);
    const categoryDisplayName = categoryData.length > 0 ? categoryData[0].display_name : null;
    
    const welcomeMessage = categoryDisplayName && category !== 'others'
      ? `Halo kak, ada yang bisa kami bantu terkait ${categoryDisplayName.toLowerCase()} kak?`
      : 'Halo kak, ada yang bisa kami bantu?';

    // Notify admins that a new chat has been created
    const io = socketConfig.getIO();
    if (io) {
      io.emit('chat-updated', { chatId, status: 'open', category, userId });
      
      // Show typing indicator first
      io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: true });
      
      // Wait 2 seconds before sending message (simulate typing)
      setTimeout(async () => {
        // Stop typing indicator
        io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: false });
        
        // Send welcome message
        const [messageResult] = await db.execute(
          'INSERT INTO messages (chat_id, sender_type, sender_name, content) VALUES (?, ?, ?, ?)',
          [chatId, 'system', 'Admin Runtera', welcomeMessage]
        );

        const [welcomeMsg] = await db.execute('SELECT * FROM messages WHERE id = ?', [messageResult.insertId]);
        
        if (welcomeMsg.length > 0) {
          io.emit('new-message', welcomeMsg[0]);
          // Notify client that Admin Runtera is online
          io.emit('admin-status', { chatId, adminName: 'Admin Runtera', online: true });
        }
      }, 2000);
    }

    res.json({ chatId, sessionId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create chat for guest (no auth required)
router.post('/guest', async (req, res) => {
  try {
    const { category = 'others' } = req.body;
    const sessionId = uuidv4();

    const [result] = await db.execute(
      'INSERT INTO chats (session_id, category, status) VALUES (?, ?, ?)',
      [sessionId, category, 'open']
    );

    const chatId = result.insertId;

    // Get category display name from database
    const [categoryData] = await db.execute('SELECT display_name FROM categories WHERE name = ?', [category]);
    const categoryDisplayName = categoryData.length > 0 ? categoryData[0].display_name : null;
    
    const welcomeMessage = categoryDisplayName && category !== 'others'
      ? `Halo kak, ada yang bisa kami bantu terkait ${categoryDisplayName.toLowerCase()} kak?`
      : 'Halo kak, ada yang bisa kami bantu?';

    // Notify admins that a new guest chat has been created
    const io = socketConfig.getIO();
    if (io) {
      io.emit('chat-updated', { chatId, status: 'open', category, userId: null });
      
      // Show typing indicator first
      io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: true });
      
      // Wait 2 seconds before sending message (simulate typing)
      setTimeout(async () => {
        // Stop typing indicator
        io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: false });
        
        // Send welcome message
        const [messageResult] = await db.execute(
          'INSERT INTO messages (chat_id, sender_type, sender_name, content) VALUES (?, ?, ?, ?)',
          [chatId, 'system', 'Admin Runtera', welcomeMessage]
        );

        const [welcomeMsg] = await db.execute('SELECT * FROM messages WHERE id = ?', [messageResult.insertId]);
        
        if (welcomeMsg.length > 0) {
          io.emit('new-message', welcomeMsg[0]);
          // Notify client that Admin Runtera is online
          io.emit('admin-status', { chatId, adminName: 'Admin Runtera', online: true });
        }
      }, 2000);
    }

    res.json({ chatId, sessionId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get user's chat history
router.get('/history', authenticate, async (req, res) => {
  try {
    const userId = req.user.id;

    const [chats] = await db.execute(
      `SELECT c.*, 
       (SELECT COUNT(*) FROM messages WHERE chat_id = c.id) as message_count,
       (SELECT content FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message
       FROM chats c 
       WHERE c.user_id = ? 
       ORDER BY c.created_at DESC`,
      [userId]
    );

    res.json(chats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get chat by session ID (for guests)
router.get('/session/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;

    const [chats] = await db.execute(
      'SELECT * FROM chats WHERE session_id = ? ORDER BY created_at DESC LIMIT 1',
      [sessionId]
    );

    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    res.json(chats[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all chats (admin only)
router.get('/admin/all', authenticateAdmin, async (req, res) => {
  try {
    const { status, category, adminId } = req.query;
    let query = `
      SELECT c.*, 
      u.name as user_name, u.email as user_email,
      a.name as admin_name,
      (SELECT COUNT(*) FROM messages WHERE chat_id = c.id) as message_count,
      (SELECT content FROM messages WHERE chat_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message
      FROM chats c
      LEFT JOIN users u ON c.user_id = u.id
      LEFT JOIN admins a ON c.claimed_by = a.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      query += ' AND c.status = ?';
      params.push(status);
    }
    if (category) {
      query += ' AND c.category = ?';
      params.push(category);
    }
    if (adminId) {
      query += ' AND c.claimed_by = ?';
      params.push(adminId);
    }

    query += ' ORDER BY c.created_at DESC';

    const [chats] = await db.execute(query, params);
    res.json(chats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get admin statistics
router.get('/admin/stats', authenticateAdmin, async (req, res) => {
  try {
    const [stats] = await db.execute(
      `SELECT 
        a.id, a.name,
        COUNT(CASE WHEN c.status = 'solved' AND c.claimed_by = a.id THEN 1 END) as solved_count,
        COUNT(CASE WHEN c.status = 'closed' AND c.claimed_by = a.id THEN 1 END) as closed_count,
        COUNT(CASE WHEN c.claimed_by = a.id AND c.status IN ('claimed', 'open') THEN 1 END) as active_count
      FROM admins a
      LEFT JOIN chats c ON c.claimed_by = a.id
      GROUP BY a.id, a.name`
    );

    res.json(stats);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Claim chat (admin)
router.post('/:chatId/claim', authenticateAdmin, async (req, res) => {
  try {
    const { chatId } = req.params;
    const adminId = req.admin.id;
    const adminName = req.admin.name;

    const [chats] = await db.execute('SELECT * FROM chats WHERE id = ?', [chatId]);
    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    if (chats[0].status === 'closed' || chats[0].status === 'solved') {
      return res.status(400).json({ error: 'Chat is already closed' });
    }

    await db.execute(
      'UPDATE chats SET status = ?, claimed_by = ?, claimed_at = NOW() WHERE id = ?',
      ['claimed', adminId, chatId]
    );

    // Send system message
    const [messageResult] = await db.execute(
      'INSERT INTO messages (chat_id, sender_type, sender_name, content) VALUES (?, ?, ?, ?)',
      [chatId, 'system', 'System', `Halo kak, dengan admin ${adminName} disini, mohon tunggu sebentar ya kak.`]
    );

    // Get the inserted message
    const [systemMessage] = await db.execute('SELECT * FROM messages WHERE id = ?', [messageResult.insertId]);

    // Broadcast system message and chat update via socket.io
    const io = socketConfig.getIO();
    if (io && systemMessage.length > 0) {
      io.emit('new-message', systemMessage[0]);
      io.emit('chat-updated', { chatId, status: 'claimed', claimedBy: adminId });
      // Notify client that admin is online
      io.emit('admin-status', { chatId, adminName, online: true });
    }

    res.json({ success: true, message: 'Chat claimed successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Close chat
router.post('/:chatId/close', authenticateAdmin, async (req, res) => {
  try {
    const { chatId } = req.params;
    const adminId = req.admin.id;

    const [chats] = await db.execute('SELECT * FROM chats WHERE id = ? AND claimed_by = ?', [chatId, adminId]);
    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found or not claimed by you' });
    }

    await db.execute(
      'UPDATE chats SET status = ?, closed_at = NOW() WHERE id = ?',
      ['closed', chatId]
    );

    res.json({ success: true, message: 'Chat closed successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Mark chat as solved
router.post('/:chatId/solve', authenticateAdmin, async (req, res) => {
  try {
    const { chatId } = req.params;
    const adminId = req.admin.id;

    const [chats] = await db.execute('SELECT * FROM chats WHERE id = ? AND claimed_by = ?', [chatId, adminId]);
    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found or not claimed by you' });
    }

    await db.execute(
      'UPDATE chats SET status = ?, closed_at = NOW() WHERE id = ?',
      ['solved', chatId]
    );

    res.json({ success: true, message: 'Chat marked as solved' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
