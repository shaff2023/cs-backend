const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/database');
const socketConfig = require('./config/socket');
const authRoutes = require('./routes/auth');
const chatRoutes = require('./routes/chats');
const messageRoutes = require('./routes/messages');
const feedbackRoutes = require('./routes/feedback');
const uploadRoutes = require('./routes/upload');
const superAdminRoutes = require('./routes/superadmin');
const categoryRoutes = require('./routes/categories');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Make io instance available to routes
socketConfig.setIO(io);

app.use(cors());
app.use(express.json());

// Serve static files (uploaded images)
app.use('/uploads', express.static('uploads'));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/superadmin', superAdminRoutes);
app.use('/api/categories', categoryRoutes);

// Socket.io for real-time messaging
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join chat room
  socket.on('join-chat', (chatId) => {
    socket.join(`chat-${chatId}`);
    console.log(`Socket ${socket.id} joined chat ${chatId}`);
  });

  // Leave chat room
  socket.on('leave-chat', (chatId) => {
    socket.leave(`chat-${chatId}`);
    console.log(`Socket ${socket.id} left chat ${chatId}`);
  });

  // Send message (real-time backup, but API routes handle the main logic)
  socket.on('send-message', async (data) => {
    try {
      const { chatId, senderType, senderId, senderName, content } = data;

      // Save message to database
      const [result] = await db.execute(
        'INSERT INTO messages (chat_id, sender_type, sender_id, sender_name, content) VALUES (?, ?, ?, ?, ?)',
        [chatId, senderType, senderId || null, senderName, content]
      );

      const [message] = await db.execute('SELECT * FROM messages WHERE id = ?', [result.insertId]);

      // Broadcast to all clients in the chat room
      if (message.length > 0) {
        io.to(`chat-${chatId}`).emit('new-message', message[0]);
      }
    } catch (error) {
      console.error('Error sending message:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Admin claims chat - DEPRECATED: Now handled by API route /chats/:chatId/claim
  // Keeping this for backward compatibility but it should not be used
  // The API route already handles claim and broadcasts via socket.io
  socket.on('claim-chat', async (data) => {
    console.warn('Socket claim-chat is deprecated. Use API route /chats/:chatId/claim instead.');
    // Do nothing - let API route handle it
  });

  // Chat status update
  socket.on('update-chat-status', async (data) => {
    try {
      const { chatId, status } = data;

      await db.execute(
        'UPDATE chats SET status = ?, closed_at = NOW() WHERE id = ?',
        [status, chatId]
      );

      io.emit('chat-updated', { chatId, status });
    } catch (error) {
      console.error('Error updating chat status:', error);
      socket.emit('error', { message: 'Failed to update chat status' });
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
