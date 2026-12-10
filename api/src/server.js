const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { initDatabase, getPool, isDbInitialized } = require('./db/pool');
const { UPLOAD_ROOT } = require('./middleware/upload');
const publicRoutes = require('./routes/public');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');

const app = express();
const PORT = Number(process.env.PORT || 5003);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(UPLOAD_ROOT));

app.get('/api/health', async (req, res) => {
  try {
    if (!isDbInitialized()) {
      await initDatabase();
    } else {
      await getPool().query('SELECT 1');
    }
    res.json({ ok: true, database: 'connected' });
  } catch (err) {
    res.status(503).json({ ok: false, database: 'disconnected', error: err.message });
  }
});

// Ensure schema is initialized before API routes if MySQL came up after server boot
app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || isDbInitialized()) {
    return next();
  }
  try {
    await initDatabase();
    return next();
  } catch (err) {
    return res.status(503).json({
      error: `Database unavailable: ${err.message}`,
    });
  }
});

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled API error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

function start() {
  app.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });

  initDatabase()
    .then(() => {
      console.log('MySQL database connected and schema verified.');
    })
    .catch((err) => {
      console.error(
        'Warning: Could not connect/initialize MySQL on startup:',
        err.message
      );
      console.error('Ensure MySQL is running and credentials in backend/.env are valid.');
    });
}

start();
