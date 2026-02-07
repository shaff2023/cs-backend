const bcrypt = require('bcryptjs');
const db = require('../config/database');

async function initAdmins() {
  try {
    // Test database connection first
    console.log('Testing database connection...');
    await db.execute('SELECT 1');
    console.log('Database connection successful!\n');

    const password = 'admin123';
    const hashedPassword = await bcrypt.hash(password, 10);

    const admins = [
      { name: 'Dicky', email: 'dicky@runtera.id', role: 'admin' },
      { name: 'Rahmah', email: 'rahmah@runtera.id', role: 'admin' },
      { name: 'Ahmad', email: 'ahmad@runtera.id', role: 'admin' },
      { name: 'Amelia', email: 'amelia@runtera.id', role: 'admin' },
      { name: 'Super Admin', email: 'superadmin@runtera.id', role: 'superadmin' }
    ];

    for (const admin of admins) {
      const [existing] = await db.execute('SELECT id FROM admins WHERE email = ?', [admin.email]);
      
      if (existing.length === 0) {
        await db.execute(
          'INSERT INTO admins (name, email, password, role) VALUES (?, ?, ?, ?)',
          [admin.name, admin.email, hashedPassword, admin.role]
        );
        console.log(`✓ Created ${admin.role}: ${admin.name} (${admin.email})`);
      } else {
        await db.execute(
          'UPDATE admins SET password = ?, role = ? WHERE email = ?',
          [hashedPassword, admin.role, admin.email]
        );
        console.log(`✓ Updated ${admin.role}: ${admin.name} (${admin.email})`);
      }
    }

    console.log('\n✅ All admins initialized with password: admin123');
    process.exit(0);
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      console.error('\n❌ Error: Cannot connect to MySQL server');
      console.error('\nPlease make sure MySQL is running:');
      console.error('  • On macOS with Homebrew: brew services start mysql');
      console.error('  • On macOS with MySQL installed: sudo /usr/local/mysql/support-files/mysql.server start');
      console.error('  • Or check MySQL is running in System Preferences\n');
      console.error('Also verify your .env file has correct database credentials:');
      console.error('  DB_HOST=localhost');
      console.error('  DB_USER=root');
      console.error('  DB_PASSWORD=your_password');
      console.error('  DB_NAME=cs_support_runtera\n');
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      console.error('\n❌ Error: Database does not exist');
      console.error('\nPlease create the database first:');
      console.error('  mysql -u root -p < database/schema.sql\n');
    } else if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('\n❌ Error: Access denied');
      console.error('\nPlease check your database credentials in .env file\n');
    } else {
      console.error('\n❌ Error initializing admins:', error.message);
      if (error.code) {
        console.error('Error code:', error.code);
      }
    }
    process.exit(1);
  }
}

initAdmins();
