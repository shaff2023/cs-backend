const express = require('express');
const db = require('../config/database');
const { authenticate, authenticateAdmin } = require('../middleware/auth');
const socketConfig = require('../config/socket');
const upload = require('../config/upload');
const path = require('path');

const router = express.Router();

// Get messages for a chat
router.get('/chat/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params;

    const [messages] = await db.execute(
      'SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC',
      [chatId]
    );

    res.json(messages);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Send message (user) with optional file upload
router.post('/', authenticate, upload.single('image'), async (req, res) => {
  try {
    const { chatId, content } = req.body;

    if (!chatId || (!content && !req.file)) {
      return res.status(400).json({ error: 'Chat ID and content or image are required' });
    }

    // Verify chat belongs to user
    const [chats] = await db.execute('SELECT * FROM chats WHERE id = ? AND user_id = ?', [chatId, req.user.id]);
    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    // Check if this is the first user message (after welcome message)
    const [existingMessages] = await db.execute(
      'SELECT COUNT(*) as count FROM messages WHERE chat_id = ? AND sender_type = ?',
      [chatId, 'user']
    );
    const isFirstUserMessage = existingMessages[0].count === 0;

    const messageContent = content || (req.file ? `[Gambar: ${req.file.originalname}]` : '');
    const filePath = req.file ? `/uploads/${req.file.filename}` : null;
    const fileName = req.file ? req.file.originalname : null;
    const fileType = req.file ? req.file.mimetype : null;

    const [result] = await db.execute(
      'INSERT INTO messages (chat_id, sender_type, sender_id, sender_name, content, file_path, file_name, file_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [chatId, 'user', req.user.id, req.user.name || 'User', messageContent, filePath, fileName, fileType]
    );

    const [message] = await db.execute('SELECT * FROM messages WHERE id = ?', [result.insertId]);

    // Broadcast to all connected clients via socket.io
    const io = socketConfig.getIO();
    if (io && message.length > 0) {
      io.emit('new-message', message[0]);

      // Send automatic reply if this is the first user message
      if (isFirstUserMessage) {
        setTimeout(() => {
          // Show typing indicator
          io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: true });
          
          // Wait 2 seconds before sending reply
          setTimeout(async () => {
            // Stop typing indicator
            io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: false });
            
            // Send auto reply
            const [autoReplyResult] = await db.execute(
              'INSERT INTO messages (chat_id, sender_type, sender_name, content) VALUES (?, ?, ?, ?)',
              [chatId, 'system', 'Admin Runtera', 'Baik, mohon menunggu balasan dari staf kami ya kak :)']
            );
            const [autoReply] = await db.execute('SELECT * FROM messages WHERE id = ?', [autoReplyResult.insertId]);
            if (autoReply.length > 0) {
              io.emit('new-message', autoReply[0]);
            }
          }, 2000);
        }, 500); // Small delay before showing typing indicator
      }
    }

    res.json(message[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Send message (guest) with optional file upload
router.post('/guest', upload.single('image'), async (req, res) => {
  try {
    const { sessionId, content } = req.body;

    if (!sessionId || (!content && !req.file)) {
      return res.status(400).json({ error: 'Session ID and content or image are required' });
    }

    // Get chat by session ID
    const [chats] = await db.execute('SELECT * FROM chats WHERE session_id = ? ORDER BY created_at DESC LIMIT 1', [sessionId]);
    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    const chatId = chats[0].id;

    // Check if this is the first user message (after welcome message)
    const [existingMessages] = await db.execute(
      'SELECT COUNT(*) as count FROM messages WHERE chat_id = ? AND sender_type = ?',
      [chatId, 'user']
    );
    const isFirstUserMessage = existingMessages[0].count === 0;

    const messageContent = content || (req.file ? `[Gambar: ${req.file.originalname}]` : '');
    const filePath = req.file ? `/uploads/${req.file.filename}` : null;
    const fileName = req.file ? req.file.originalname : null;
    const fileType = req.file ? req.file.mimetype : null;

    const [result] = await db.execute(
      'INSERT INTO messages (chat_id, sender_type, sender_name, content, file_path, file_name, file_type) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [chatId, 'user', 'Guest', messageContent, filePath, fileName, fileType]
    );

    const [message] = await db.execute('SELECT * FROM messages WHERE id = ?', [result.insertId]);

    // Broadcast to all connected clients via socket.io
    const io = socketConfig.getIO();
    if (io && message.length > 0) {
      io.emit('new-message', message[0]);

      // Send automatic reply if this is the first user message
      if (isFirstUserMessage) {
        setTimeout(() => {
          // Show typing indicator
          io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: true });
          
          // Wait 2 seconds before sending reply
          setTimeout(async () => {
            // Stop typing indicator
            io.emit('typing', { chatId, senderName: 'Admin Runtera', isTyping: false });
            
            // Send auto reply
            const [autoReplyResult] = await db.execute(
              'INSERT INTO messages (chat_id, sender_type, sender_name, content) VALUES (?, ?, ?, ?)',
              [chatId, 'system', 'Admin Runtera', 'Baik, mohon menunggu balasan dari staf kami ya kak :)']
            );
            const [autoReply] = await db.execute('SELECT * FROM messages WHERE id = ?', [autoReplyResult.insertId]);
            if (autoReply.length > 0) {
              io.emit('new-message', autoReply[0]);
            }
          }, 2000);
        }, 500); // Small delay before showing typing indicator
      }
    }

    res.json(message[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Send message (admin) with optional file upload
router.post('/admin', authenticateAdmin, upload.single('image'), async (req, res) => {
  try {
    const { chatId, content } = req.body;

    if (!chatId || (!content && !req.file)) {
      return res.status(400).json({ error: 'Chat ID and content or image are required' });
    }

    // Verify chat is claimed by this admin
    const [chats] = await db.execute('SELECT * FROM chats WHERE id = ? AND claimed_by = ?', [chatId, req.admin.id]);
    if (chats.length === 0) {
      return res.status(404).json({ error: 'Chat not found or not claimed by you' });
    }

    const messageContent = content || (req.file ? `[Gambar: ${req.file.originalname}]` : '');
    const filePath = req.file ? `/uploads/${req.file.filename}` : null;
    const fileName = req.file ? req.file.originalname : null;
    const fileType = req.file ? req.file.mimetype : null;

    const [result] = await db.execute(
      'INSERT INTO messages (chat_id, sender_type, sender_id, sender_name, content, file_path, file_name, file_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [chatId, 'admin', req.admin.id, req.admin.name, messageContent, filePath, fileName, fileType]
    );

    const [message] = await db.execute('SELECT * FROM messages WHERE id = ?', [result.insertId]);

    // Broadcast to all connected clients via socket.io
    const io = socketConfig.getIO();
    if (io && message.length > 0) {
      // Show typing indicator before sending
      io.emit('typing', { chatId, senderName: req.admin.name, isTyping: true });
      
      // Wait 1.5 seconds before sending message (simulate typing)
      setTimeout(() => {
        // Stop typing indicator
        io.emit('typing', { chatId, senderName: req.admin.name, isTyping: false });
        
        // Send message
        io.emit('new-message', message[0]);
      }, 1500);
    }

    res.json(message[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
