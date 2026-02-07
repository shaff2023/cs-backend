const express = require('express');
const db = require('../config/database');

const router = express.Router();

// Get active categories (public endpoint)
router.get('/active', async (req, res) => {
  try {
    const [categories] = await db.execute(
      'SELECT name, display_name FROM categories WHERE is_active = TRUE ORDER BY name'
    );
    res.json(categories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
