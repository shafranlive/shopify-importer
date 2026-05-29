const express = require('express');
const db = require('../db');

const router = express.Router();

// GET summary stats
router.get('/summary', (req, res) => {
  const totalDevices  = db.prepare('SELECT COUNT(*) as c FROM device_sessions').get().c;
  const totalCountries= db.prepare("SELECT COUNT(DISTINCT country_code) as c FROM device_sessions WHERE country_code != '' AND country_code IS NOT NULL").get().c;
  const totalImports  = db.prepare('SELECT SUM(import_count) as c FROM device_sessions').get().c || 0;
  const activeToday   = db.prepare("SELECT COUNT(*) as c FROM device_sessions WHERE date(last_seen) = date('now')").get().c;

  res.json({ totalDevices, totalCountries, totalImports, activeToday });
});

// GET all device sessions (paginated)
router.get('/', (req, res) => {
  const { search, country, device_type, limit = 50, offset = 0 } = req.query;
  const where = [];
  const params = [];

  if (search) {
    where.push('(ip LIKE ? OR browser LIKE ? OR os LIKE ? OR city LIKE ? OR country LIKE ?)');
    const s = `%${search}%`;
    params.push(s, s, s, s, s);
  }
  if (country) { where.push('country_code = ?'); params.push(country); }
  if (device_type) { where.push('device_type = ?'); params.push(device_type); }

  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const sessions = db.prepare(`
    SELECT * FROM device_sessions ${w}
    ORDER BY last_seen DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(limit), Number(offset));

  const total = db.prepare(`SELECT COUNT(*) as c FROM device_sessions ${w}`).get(...params).c;

  res.json({ sessions, total });
});

// GET country breakdown
router.get('/countries', (req, res) => {
  const rows = db.prepare(`
    SELECT
      country,
      country_code,
      COUNT(*) as device_count,
      SUM(import_count) as total_imports,
      MAX(last_seen) as last_seen
    FROM device_sessions
    WHERE country IS NOT NULL AND country != ''
    GROUP BY country_code
    ORDER BY total_imports DESC
  `).all();
  res.json(rows);
});

// GET browser breakdown
router.get('/browsers', (req, res) => {
  const rows = db.prepare(`
    SELECT browser, COUNT(*) as count, SUM(import_count) as imports
    FROM device_sessions
    WHERE browser IS NOT NULL AND browser != ''
    GROUP BY browser ORDER BY count DESC
  `).all();
  res.json(rows);
});

// GET OS breakdown
router.get('/os', (req, res) => {
  const rows = db.prepare(`
    SELECT os, COUNT(*) as count, SUM(import_count) as imports
    FROM device_sessions
    WHERE os IS NOT NULL AND os != ''
    GROUP BY os ORDER BY count DESC
  `).all();
  res.json(rows);
});

// GET device type breakdown
router.get('/device-types', (req, res) => {
  const rows = db.prepare(`
    SELECT device_type, COUNT(*) as count, SUM(import_count) as imports
    FROM device_sessions
    WHERE device_type IS NOT NULL
    GROUP BY device_type ORDER BY count DESC
  `).all();
  res.json(rows);
});

// GET recent import activity by device (timeline of imports per session)
router.get('/activity', (req, res) => {
  const rows = db.prepare(`
    SELECT
      date(j.created_at) as date,
      j.ip,
      j.country,
      j.city,
      j.browser,
      j.os,
      j.device_type,
      COUNT(*) as imports,
      SUM(CASE WHEN j.status = 'success' THEN 1 ELSE 0 END) as success,
      SUM(CASE WHEN j.status = 'failed' THEN 1 ELSE 0 END) as failed
    FROM import_jobs j
    WHERE j.ip IS NOT NULL
    GROUP BY date(j.created_at), j.ip
    ORDER BY date DESC
    LIMIT 100
  `).all();
  res.json(rows);
});

// GET single device session detail
router.get('/:id', (req, res) => {
  const session = db.prepare('SELECT * FROM device_sessions WHERE id = ?').get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });

  // Recent jobs from this IP
  const jobs = db.prepare(`
    SELECT j.*, s.name as store_name
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    WHERE j.ip = ?
    ORDER BY j.created_at DESC
    LIMIT 20
  `).all(session.ip);

  res.json({ session, jobs });
});

module.exports = router;
