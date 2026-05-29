const express = require('express');
const db = require('../db');

const router = express.Router();

// Helper — return all settings as a plain object
function getAllSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  return obj;
}

// GET /api/settings — return all settings
router.get('/', (req, res) => {
  res.json(getAllSettings());
});

// PATCH /api/settings — update one or many { key: value } pairs
router.patch('/', (req, res) => {
  const updates = req.body;
  if (!updates || typeof updates !== 'object') {
    return res.status(400).json({ error: 'Body must be a key/value object' });
  }
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const runAll = db.transaction((entries) => {
    for (const [k, v] of entries) upsert.run(k, String(v));
  });
  runAll(Object.entries(updates));
  res.json(getAllSettings());
});

// POST /api/settings/reset — reset all to defaults
router.post('/reset', (req, res) => {
  const { SETTING_DEFAULTS } = require('../db');
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  const runAll = db.transaction((entries) => {
    for (const [k, v] of entries) upsert.run(k, v);
  });
  runAll(Object.entries(SETTING_DEFAULTS));
  res.json(getAllSettings());
});

// POST /api/settings/clear-history — prune import_jobs by retention setting
router.post('/clear-history', (req, res) => {
  const { days } = req.body;
  const retention = parseInt(days, 10);
  if (!retention || retention <= 0) {
    return res.status(400).json({ error: 'days must be a positive integer' });
  }
  const cutoff = new Date(Date.now() - retention * 86400000).toISOString();
  const result = db.prepare(
    "DELETE FROM import_jobs WHERE created_at < ?"
  ).run(cutoff);
  res.json({ deleted: result.changes, cutoff });
});

// POST /api/settings/clear-all-history — wipe everything
router.post('/clear-all-history', (req, res) => {
  const r1 = db.prepare('DELETE FROM import_jobs').run();
  const r2 = db.prepare('DELETE FROM device_sessions').run();
  const r3 = db.prepare('DELETE FROM system_logs').run();
  res.json({ jobs: r1.changes, sessions: r2.changes, logs: r3.changes });
});

module.exports = router;
