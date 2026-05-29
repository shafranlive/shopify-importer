const express = require('express');
const cors = require('cors');
const path = require('path');

// Initialise DB first (runs migrations)
require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Routes
app.use('/api/stores', require('./routes/stores'));
app.use('/api/imports', require('./routes/imports'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/detect', require('./routes/detect'));
app.use('/api/logs', require('./routes/logs'));
app.use('/api/devices', require('./routes/devices'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/scan',    require('./routes/scan'));
app.use('/api/publish', require('./routes/publish'));

// Serve built frontend in production
const distPath = path.join(__dirname, '../client/dist');
app.use(express.static(distPath));
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(distPath, 'index.html'));
  }
});

// Global error handler — logs all unhandled errors to system_logs
app.use((err, req, res, next) => {
  try {
    const { v4: uuidv4 } = require('uuid');
    const db = require('./db');
    db.prepare(`INSERT INTO system_logs (id, level, context, message, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(uuidv4(), 'error', `http:${req.method}:${req.path}`, err.message, err.stack || null, new Date().toISOString());
  } catch (_) { /* never crash on logging failure */ }
  console.error('[Server Error]', err.message);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 Shopify Importer server running at http://localhost:${PORT}`);
  console.log(`📦 API: http://localhost:${PORT}/api`);
});

// Catch unhandled promise rejections and log them
process.on('unhandledRejection', (reason) => {
  try {
    const { v4: uuidv4 } = require('uuid');
    const db = require('./db');
    const msg = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? reason.stack : null;
    db.prepare(`INSERT INTO system_logs (id, level, context, message, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(uuidv4(), 'error', 'process:unhandledRejection', msg, stack, new Date().toISOString());
  } catch (_) {}
  console.error('[Unhandled Rejection]', reason);
});
