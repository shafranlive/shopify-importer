/**
 * Multi-platform publishing routes
 * Manages connected publishing platforms (WooCommerce, BigCommerce, Wix, Squarespace)
 * and dispatches product publish jobs.
 */
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { PLATFORMS, testPlatformConnection, publishProduct } = require('../services/publishers');
const { parseShopifyProduct } = require('../services/parsers/shopify');
const { parseWooCommerceProduct } = require('../services/parsers/woocommerce');
const { parseAmazonProduct } = require('../services/parsers/amazon');
const { parseGenericProduct } = require('../services/parsers/generic');

const router = express.Router();

// ── Platform config helpers ───────────────────────────────────────────────

function maskCredentials(creds) {
  const masked = { ...creds };
  for (const k of ['access_token', 'consumer_secret', 'api_key']) {
    if (masked[k]) masked[k] = masked[k].substring(0, 6) + '••••••••';
  }
  return masked;
}

function platformResponse(row) {
  if (!row) return null;
  return {
    ...row,
    credentials: maskCredentials(JSON.parse(row.credentials || '{}')),
  };
}

// GET /api/publish/platforms-meta — return all available platform types
router.get('/platforms-meta', (req, res) => {
  res.json(PLATFORMS);
});

// GET /api/publish/platforms — list connected platforms
router.get('/platforms', (req, res) => {
  const rows = db.prepare('SELECT * FROM publish_platforms ORDER BY created_at DESC').all();
  res.json(rows.map(platformResponse));
});

// POST /api/publish/platforms — add a platform
router.post('/platforms', async (req, res) => {
  const { name, platform, credentials } = req.body;
  if (!name || !platform || !credentials) {
    return res.status(400).json({ error: 'name, platform, and credentials are required' });
  }
  if (!PLATFORMS[platform]) {
    return res.status(400).json({ error: `Unknown platform: ${platform}` });
  }

  // Test connection
  let testResult;
  try {
    testResult = await testPlatformConnection(platform, credentials);
  } catch (err) {
    return res.status(400).json({ error: `Connection test failed: ${err.message}` });
  }
  if (!testResult.ok) {
    return res.status(400).json({ error: testResult.error || 'Connection failed' });
  }

  const id = uuidv4();
  db.prepare(`INSERT INTO publish_platforms (id, name, platform, credentials, is_active, created_at)
    VALUES (?, ?, ?, ?, 1, ?)`)
    .run(id, name, platform, JSON.stringify(credentials), new Date().toISOString());

  const row = db.prepare('SELECT * FROM publish_platforms WHERE id = ?').get(id);
  res.json({ platform: platformResponse(row), testResult });
});

// POST /api/publish/platforms/:id/test — re-test connection
router.post('/platforms/:id/test', async (req, res) => {
  const row = db.prepare('SELECT * FROM publish_platforms WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Platform not found' });

  try {
    const creds = JSON.parse(row.credentials);
    const result = await testPlatformConnection(row.platform, creds);
    res.json(result);
  } catch (err) {
    res.json({ ok: false, error: err.message });
  }
});

// DELETE /api/publish/platforms/:id — cascade delete jobs first
router.delete('/platforms/:id', (req, res) => {
  const id = req.params.id;
  try {
    db.prepare('DELETE FROM publish_jobs WHERE platform_id = ?').run(id);
    db.prepare('DELETE FROM publish_platforms WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Publish job ───────────────────────────────────────────────────────────

/**
 * POST /api/publish/jobs
 * Body: { platform_id, source_url, product_data? }
 *   - If product_data is provided, skip fetching
 *   - Otherwise fetch from source_url and publish
 */
router.post('/jobs', async (req, res) => {
  const { platform_id, source_url, product_data } = req.body;
  if (!platform_id || !source_url) {
    return res.status(400).json({ error: 'platform_id and source_url are required' });
  }

  const platformRow = db.prepare('SELECT * FROM publish_platforms WHERE id = ?').get(platform_id);
  if (!platformRow) return res.status(404).json({ error: 'Platform not found' });

  const jobId = uuidv4();
  db.prepare(`INSERT INTO publish_jobs (id, platform_id, source_url, status, created_at)
    VALUES (?, ?, ?, 'queued', ?)`)
    .run(jobId, platform_id, source_url, new Date().toISOString());

  res.json({ jobId, status: 'queued' });

  // Run async
  setImmediate(async () => {
    try {
      db.prepare("UPDATE publish_jobs SET status = 'running' WHERE id = ?").run(jobId);

      // Fetch product
      let productData = product_data;
      if (!productData) {
        const url = source_url.toLowerCase();
        try {
          if (url.includes('amazon.')) {
            productData = await parseAmazonProduct(source_url);
          } else if (url.includes('/products/')) {
            productData = await parseShopifyProduct(source_url);
          } else if (url.includes('/product/') || url.includes('/shop/')) {
            productData = await parseWooCommerceProduct(source_url);
          } else {
            productData = await parseGenericProduct(source_url);
          }
        } catch {
          productData = await parseGenericProduct(source_url);
        }
      }

      db.prepare("UPDATE publish_jobs SET product_name = ?, source_type = ? WHERE id = ?")
        .run(productData.title || null, productData.source_type || 'generic', jobId);

      const creds = JSON.parse(platformRow.credentials);
      const result = await publishProduct(platformRow.platform, creds, productData);

      db.prepare(`UPDATE publish_jobs SET
        status = 'success',
        platform_product_id = ?,
        platform_product_url = ?,
        completed_at = ?
        WHERE id = ?`)
        .run(result.product_id, result.product_url, new Date().toISOString(), jobId);

      db.prepare('UPDATE publish_platforms SET last_used_at = ? WHERE id = ?')
        .run(new Date().toISOString(), platform_id);

    } catch (err) {
      db.prepare(`UPDATE publish_jobs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`)
        .run(err.message, new Date().toISOString(), jobId);

      try {
        db.prepare(`INSERT INTO system_logs (id, level, context, message, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
          .run(uuidv4(), 'error', `publish:${platformRow.platform}`, err.message, err.stack, new Date().toISOString());
      } catch (_) {}
    }
  });
});

// GET /api/publish/jobs — list all publish jobs
router.get('/jobs', (req, res) => {
  const jobs = db.prepare(`
    SELECT j.*, p.name as platform_name, p.platform as platform_type
    FROM publish_jobs j
    LEFT JOIN publish_platforms p ON p.id = j.platform_id
    ORDER BY j.created_at DESC
    LIMIT 200
  `).all();
  res.json(jobs);
});

module.exports = router;
