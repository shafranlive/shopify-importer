const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

const router = express.Router();

// GET logs (paginated, filterable)
router.get('/', (req, res) => {
  const { level, store_id, search, limit = 100, offset = 0 } = req.query;
  const where = [];
  const params = [];

  if (level && level !== 'all') { where.push('level = ?'); params.push(level); }
  if (store_id) { where.push('store_id = ?'); params.push(store_id); }
  if (search) {
    where.push('(message LIKE ? OR source_url LIKE ? OR context LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const logs = db.prepare(`
    SELECT * FROM system_logs
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(limit), Number(offset));

  const total = db.prepare(`SELECT COUNT(*) as count FROM system_logs ${whereClause}`).get(...params);

  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN level = 'error' THEN 1 ELSE 0 END) as errors,
      SUM(CASE WHEN level = 'warn' THEN 1 ELSE 0 END) as warnings,
      SUM(CASE WHEN level = 'info' THEN 1 ELSE 0 END) as info
    FROM system_logs
  `).get();

  res.json({ logs, total: total.count, stats });
});

// POST write a log entry manually (for client-side errors)
router.post('/', (req, res) => {
  const { level = 'info', context, message, detail } = req.body;
  if (!message) return res.status(400).json({ error: 'message is required' });

  db.prepare(`INSERT INTO system_logs (id, level, context, message, detail, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(
    uuidv4(), level, context || 'client', message, detail || null, new Date().toISOString()
  );

  res.json({ success: true });
});

// DELETE clear all logs
router.delete('/', (req, res) => {
  db.prepare('DELETE FROM system_logs').run();
  res.json({ success: true });
});

// GET download logs as .log file
router.get('/download', (req, res) => {
  const { level, store_id } = req.query;
  const where = [];
  const params = [];

  if (level && level !== 'all') { where.push('level = ?'); params.push(level); }
  if (store_id) { where.push('store_id = ?'); params.push(store_id); }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const logs = db.prepare(`SELECT * FROM system_logs ${whereClause} ORDER BY created_at ASC`).all(...params);

  const lines = logs.map((log) => {
    const ts = log.created_at;
    const lvl = log.level.toUpperCase().padEnd(5);
    const ctx = log.context ? `[${log.context}] ` : '';
    const store = log.store_name ? `{store:${log.store_name}} ` : '';
    const job = log.job_id ? `{job:${log.job_id.slice(0, 8)}} ` : '';
    const url = log.source_url ? `\n    source: ${log.source_url}` : '';
    const detail = log.detail ? `\n    stack: ${log.detail.split('\n')[0]}` : '';
    return `${ts} [${lvl}] ${ctx}${store}${job}${log.message}${url}${detail}`;
  });

  const header = [
    '='.repeat(80),
    `Shopify Importer — System Logs`,
    `Generated: ${new Date().toISOString()}`,
    `Total entries: ${logs.length}`,
    '='.repeat(80),
    '',
  ].join('\n');

  const content = header + lines.join('\n') + '\n';

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="shopify-importer-logs-${Date.now()}.log"`);
  res.send(content);
});

// GET download logs as JSON
router.get('/download-json', (req, res) => {
  const logs = db.prepare('SELECT * FROM system_logs ORDER BY created_at ASC').all();
  const payload = {
    exported_at: new Date().toISOString(),
    app: 'shopify-importer',
    version: '1.0.0',
    total: logs.length,
    logs,
  };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="shopify-importer-logs-${Date.now()}.json"`);
  res.send(JSON.stringify(payload, null, 2));
});

module.exports = router;
