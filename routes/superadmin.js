const express = require('express');
const db = require('../config/database');
const { authenticateSuperAdmin } = require('../middleware/superadmin');
const bcrypt = require('bcryptjs');

const router = express.Router();

// Get statistics
router.get('/stats', authenticateSuperAdmin, async (req, res) => {
  try {
    const [stats] = await db.execute(
      `SELECT 
        COUNT(CASE WHEN status = 'open' THEN 1 END) as open_count,
        COUNT(CASE WHEN status = 'claimed' THEN 1 END) as claimed_count,
        COUNT(CASE WHEN status = 'closed' THEN 1 END) as closed_count,
        COUNT(CASE WHEN status = 'solved' THEN 1 END) as solved_count,
        COUNT(*) as total_chats
      FROM chats`
    );

    res.json(stats[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all categories
router.get('/categories', authenticateSuperAdmin, async (req, res) => {
  try {
    const [categories] = await db.execute('SELECT * FROM categories ORDER BY name');
    res.json(categories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create category
router.post('/categories', authenticateSuperAdmin, async (req, res) => {
  try {
    const { name, display_name } = req.body;

    if (!name || !display_name) {
      return res.status(400).json({ error: 'Name and display_name are required' });
    }

    const [result] = await db.execute(
      'INSERT INTO categories (name, display_name) VALUES (?, ?)',
      [name, display_name]
    );

    res.json({ success: true, categoryId: result.insertId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Category already exists' });
    }
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update category
router.put('/categories/:id', authenticateSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { display_name, is_active } = req.body;

    await db.execute(
      'UPDATE categories SET display_name = ?, is_active = ? WHERE id = ?',
      [display_name, is_active !== undefined ? is_active : true, id]
    );

    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete category
router.delete('/categories/:id', authenticateSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await db.execute('DELETE FROM categories WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all admins
router.get('/admins', authenticateSuperAdmin, async (req, res) => {
  try {
    const [admins] = await db.execute(
      'SELECT id, name, email, role, created_at FROM admins ORDER BY created_at DESC'
    );
    res.json(admins);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create admin
router.post('/admins', authenticateSuperAdmin, async (req, res) => {
  try {
    const { name, email, password, role = 'admin' } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await db.execute(
      'INSERT INTO admins (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email, hashedPassword, role]
    );

    res.json({ success: true, adminId: result.insertId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update admin
router.put('/admins/:id', authenticateSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, password, role } = req.body;

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await db.execute(
        'UPDATE admins SET name = ?, email = ?, password = ?, role = ? WHERE id = ?',
        [name, email, hashedPassword, role, id]
      );
    } else {
      await db.execute(
        'UPDATE admins SET name = ?, email = ?, role = ? WHERE id = ?',
        [name, email, role, id]
      );
    }

    res.json({ success: true });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete admin
router.delete('/admins/:id', authenticateSuperAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Prevent deleting yourself
    if (parseInt(id) === req.superAdmin.id) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    await db.execute('DELETE FROM admins WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
