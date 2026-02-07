const jwt = require('jsonwebtoken');
const db = require('../config/database');

const authenticateSuperAdmin = async (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    // Check if admin is superadmin
    const [admins] = await db.execute('SELECT role FROM admins WHERE id = ?', [decoded.id]);
    if (admins.length === 0 || admins[0].role !== 'superadmin') {
      return res.status(403).json({ error: 'Superadmin access required' });
    }

    req.superAdmin = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};

module.exports = { authenticateSuperAdmin };
