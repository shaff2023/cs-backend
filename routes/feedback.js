const express = require('express');
const db = require('../config/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Submit feedback (user or guest)
router.post('/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params;
    const { rating, comment, sessionId } = req.body;

    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });
    }

    // Verify chat exists
    let chatResult;
    if (req.headers.authorization) {
      // User is authenticated
      const token = req.headers.authorization.split(' ')[1];
      const jwt = require('jsonwebtoken');
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        chatResult = await db.execute(
          'SELECT * FROM chats WHERE id = ? AND user_id = ?',
          [chatId, decoded.id]
        );
      } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
      }
    } else if (sessionId) {
      // Guest user
      chatResult = await db.execute(
        'SELECT * FROM chats WHERE id = ? AND session_id = ?',
        [chatId, sessionId]
      );
    } else {
      // Try to find chat without user_id (guest chat)
      chatResult = await db.execute(
        'SELECT * FROM chats WHERE id = ? AND user_id IS NULL',
        [chatId]
      );
    }

    if (chatResult[0].length === 0) {
      return res.status(404).json({ error: 'Chat not found' });
    }

    // Check if feedback already exists
    const [existing] = await db.execute('SELECT * FROM feedback WHERE chat_id = ?', [chatId]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Feedback already submitted' });
    }

    const [result] = await db.execute(
      'INSERT INTO feedback (chat_id, rating, comment) VALUES (?, ?, ?)',
      [chatId, rating, comment]
    );

    res.json({ success: true, feedbackId: result.insertId });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get feedback for a chat
router.get('/:chatId', async (req, res) => {
  try {
    const { chatId } = req.params;

    const [feedback] = await db.execute('SELECT * FROM feedback WHERE chat_id = ?', [chatId]);

    if (feedback.length === 0) {
      return res.status(404).json({ error: 'Feedback not found' });
    }

    res.json(feedback[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
