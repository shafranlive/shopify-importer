const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { testConnection, ensureGangMediaMetafield } = require('../services/shopify');

const router = express.Router();

// GET all stores
router.get('/', (req, res) => {
  const stores = db.prepare(`
    SELECT s.*,
      COUNT(j.id) as total_imports,
      SUM(CASE WHEN j.status = 'success' THEN 1 ELSE 0 END) as success_count,
      SUM(CASE WHEN j.status = 'failed' THEN 1 ELSE 0 END) as failed_count
    FROM stores s
    LEFT JOIN import_jobs j ON j.store_id = s.id
    GROUP BY s.id
    ORDER BY s.created_at DESC
  `).all();
  res.json(stores);
});

// GET single store
router.get('/:id', (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Store not found' });
  res.json(store);
});

// POST create store
router.post('/', async (req, res) => {
  const { name, url, access_token } = req.body;
  if (!name || !url || !access_token) {
    return res.status(400).json({ error: 'name, url, and access_token are required' });
  }

  // Normalize URL
  let storeUrl = url.trim();
  if (!storeUrl.startsWith('http')) storeUrl = `https://${storeUrl}`;
  storeUrl = storeUrl.replace(/\/$/, '');

  // Step 1: Test connection — fast REST call only
  let shop;
  try {
    shop = await testConnection(storeUrl, access_token);
  } catch (err) {
    return res.status(400).json({ error: `Connection failed: ${err.message}` });
  }

  // Step 2: Save store to DB immediately
  const id = uuidv4();
  db.prepare(`
    INSERT INTO stores (id, name, url, access_token, is_active, created_at)
    VALUES (?, ?, ?, ?, 1, ?)
  `).run(id, name || shop.name, storeUrl, access_token, new Date().toISOString());

  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(id);

  // Step 3: Respond immediately — don't block on metafield check
  res.json({ store, shop, metafieldStatus: 'pending' });

  // Step 4: Run metafield verification in background (fire-and-forget)
  setImmediate(async () => {
    try {
      const mfResult = await ensureGangMediaMetafield(storeUrl, access_token);
      db.prepare(`INSERT OR REPLACE INTO store_metafields
        (id, store_id, metafield_definition_id, namespace, key_name, type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(uuidv4(), id, String(mfResult.definition.id), 'theme', 'gang_media', 'list.file_reference', new Date().toISOString());
    } catch (mfErr) {
      // Log to system_logs but don't crash — metafield can be retried via Test Connection
      try {
        db.prepare(`INSERT INTO system_logs (id, level, context, store_id, store_name, message, detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(uuidv4(), 'warn', 'store:metafield_setup', id, name || shop.name,
            `Metafield setup warning: ${mfErr.message}`, mfErr.stack || null, new Date().toISOString());
      } catch (_) {}
    }
  });
});

// PUT update store
router.put('/:id', (req, res) => {
  const { name, url, access_token, is_active } = req.body;
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Store not found' });

  db.prepare(`
    UPDATE stores SET name = ?, url = ?, access_token = ?, is_active = ? WHERE id = ?
  `).run(
    name ?? store.name,
    url ?? store.url,
    access_token ?? store.access_token,
    is_active ?? store.is_active,
    req.params.id
  );

  res.json(db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id));
});

// DELETE store — cascade-delete all child rows first to avoid FK constraint errors
router.delete('/:id', (req, res) => {
  const id = req.params.id;
  const del = db.transaction(() => {
    db.prepare('DELETE FROM store_metafields WHERE store_id = ?').run(id);
    db.prepare('DELETE FROM import_jobs WHERE store_id = ?').run(id);
    db.prepare('DELETE FROM stores WHERE id = ?').run(id);
  });
  try {
    del();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST test connection
router.post('/:id/test', async (req, res) => {
  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id);
  if (!store) return res.status(404).json({ error: 'Store not found' });

  // Fast REST-only connection test — respond immediately
  let shop;
  try {
    shop = await testConnection(store.url, store.access_token);
  } catch (err) {
    return res.json({ connected: false, error: err.message });
  }

  res.json({ connected: true, shop });

  // Background: re-verify / create metafield definition
  setImmediate(async () => {
    try {
      const mfResult = await ensureGangMediaMetafield(store.url, store.access_token);
      db.prepare(`INSERT OR REPLACE INTO store_metafields
        (id, store_id, metafield_definition_id, namespace, key_name, type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(uuidv4(), store.id, String(mfResult.definition.id), 'theme', 'gang_media', 'list.file_reference', new Date().toISOString());
    } catch (_) {}
  });
});

module.exports = router;
