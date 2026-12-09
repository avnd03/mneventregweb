const { initDatabase, getPool } = require('./pool');

(async () => {
  try {
    await initDatabase();
    console.log('MySQL database initialized successfully.');
    await getPool().end();
    process.exit(0);
  } catch (err) {
    console.error('Database initialization failed:', err.message);
    process.exit(1);
  }
})();
