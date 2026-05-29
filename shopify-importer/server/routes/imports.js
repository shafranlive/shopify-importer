const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { addSSEClient } = require('../queue');
const { runImport, detectSourceType } = require('../services/importer');
const { captureDeviceInfo, upsertSession } = require('../services/deviceInfo');

const router = express.Router();

// GET all import jobs (paginated with filters)
router.get('/', (req, res) => {
  const { store_id, status, source_type, search, limit = 50, offset = 0 } = req.query;
  let where = [];
  let params = [];

  if (store_id) { where.push('j.store_id = ?'); params.push(store_id); }
  if (status) { where.push('j.status = ?'); params.push(status); }
  if (source_type) { where.push('j.source_type = ?'); params.push(source_type); }
  if (search) {
    where.push('(j.source_url LIKE ? OR j.product_name LIKE ?)');
    params.push(`%${search}%`, `%${search}%`);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const jobs = db.prepare(`
    SELECT j.*, s.name as store_name, s.url as store_url
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    ${whereClause}
    ORDER BY j.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, Number(limit), Number(offset));

  const total = db.prepare(`
    SELECT COUNT(*) as count FROM import_jobs j ${whereClause}
  `).get(...params);

  res.json({ jobs, total: total.count });
});

// GET check for duplicate — MUST be before /:id to avoid route shadowing
router.get('/check', (req, res) => {
  const { store_id, url } = req.query;
  if (!store_id || !url) return res.status(400).json({ error: 'store_id and url required' });

  // Find all successful previous imports of this URL into this store, most recent first
  const existing = db.prepare(`
    SELECT j.id, j.source_url, j.product_name, j.shopify_product_id, j.shopify_product_url,
           j.created_at, j.completed_at, j.browser, j.os, j.device_type, j.country, j.city, j.ip,
           s.name as store_name
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    WHERE j.store_id = ? AND j.source_url = ? AND j.status = 'success'
    ORDER BY j.created_at DESC
    LIMIT 5
  `).all(store_id, url.trim());

  // Also check any other store that already imported this URL (cross-store awareness)
  const otherStores = db.prepare(`
    SELECT j.id, j.source_url, j.product_name, j.shopify_product_id, j.shopify_product_url,
           j.created_at, j.browser, j.os, j.device_type, j.country, j.city, j.ip,
           s.name as store_name
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    WHERE j.store_id != ? AND j.source_url = ? AND j.status = 'success'
    ORDER BY j.created_at DESC
    LIMIT 3
  `).all(store_id, url.trim());

  res.json({
    isDuplicate: existing.length > 0,
    sameStore: existing,
    otherStores,
  });
});

// GET single job — must be AFTER /check
router.get('/:id', (req, res) => {
  const job = db.prepare(`
    SELECT j.*, s.name as store_name, s.url as store_url
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    WHERE j.id = ?
  `).get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  job.step_log = JSON.parse(job.step_log || '[]');
  res.json(job);
});

// POST create import jobs (bulk)
// Body: { store_id, urls: string[] }
//   OR for duplicate resolution: { store_id, urls: [{ url, action, target_product_id }] }
router.post('/', async (req, res) => {
  const { store_id, urls } = req.body;
  if (!store_id || !urls || !Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({ error: 'store_id and urls[] are required' });
  }

  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(store_id);
  if (!store) return res.status(404).json({ error: 'Store not found' });

  // Capture device / IP / geo info (non-blocking — don't delay response)
  let deviceInfo = null;
  let sessionId = null;
  try {
    deviceInfo = await captureDeviceInfo(req);
    sessionId = await upsertSession(deviceInfo);
  } catch (_) { /* never block imports due to tracking failure */ }

  const jobs = [];
  for (const rawEntry of urls) {
    // Support both plain string and { url, action, target_product_id } object
    const url    = (typeof rawEntry === 'string' ? rawEntry : rawEntry.url || '').trim();
    const action = (typeof rawEntry === 'object' ? rawEntry.action : null) || 'new';
    const targetProductId = (typeof rawEntry === 'object' ? rawEntry.target_product_id : null) || null;

    if (!url) continue;
    const id = uuidv4();
    const sourceType = detectSourceType(url);
    db.prepare(`
      INSERT INTO import_jobs
        (id, store_id, source_url, source_type, status, action, target_product_id,
         ip, user_agent, browser, os, device_type, country, city, session_id, created_at)
      VALUES (?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      id, store_id, url, sourceType, action, targetProductId,
      deviceInfo?.ip || null,
      deviceInfo?.uaString || null,
      deviceInfo?.browser || null,
      deviceInfo?.os || null,
      deviceInfo?.deviceType || null,
      deviceInfo?.country || null,
      deviceInfo?.city || null,
      sessionId || null
    );
    jobs.push({ id, url, sourceType, action });
  }

  res.json({ jobs });

  // Run imports async (non-blocking)
  for (const job of jobs) {
    setImmediate(() => runImport(job.id));
  }
});

// POST retry a failed job
router.post('/:id/retry', async (req, res) => {
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  // Update device info on retry
  let deviceInfo = null;
  let sessionId = null;
  try {
    deviceInfo = await captureDeviceInfo(req);
    sessionId = await upsertSession(deviceInfo);
  } catch (_) {}

  db.prepare(`
    UPDATE import_jobs
    SET status = 'queued', error_message = NULL, step_log = '[]', completed_at = NULL,
        ip = COALESCE(?, ip), user_agent = COALESCE(?, user_agent),
        browser = COALESCE(?, browser), os = COALESCE(?, os),
        device_type = COALESCE(?, device_type), country = COALESCE(?, country),
        city = COALESCE(?, city), session_id = COALESCE(?, session_id)
    WHERE id = ?
  `).run(
    deviceInfo?.ip, deviceInfo?.uaString,
    deviceInfo?.browser, deviceInfo?.os,
    deviceInfo?.deviceType, deviceInfo?.country,
    deviceInfo?.city, sessionId,
    job.id
  );

  res.json({ success: true, jobId: job.id });
  setImmediate(() => runImport(job.id));
});

// DELETE job
router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM import_jobs WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// SSE endpoint for all jobs (global stream) — must be before /:id/stream
router.get('/stream/all', (req, res) => {
  addSSEClient('__all__', res);
});

// SSE endpoint for real-time job updates
router.get('/:id/stream', (req, res) => {
  addSSEClient(req.params.id, res);
});

module.exports = router;
