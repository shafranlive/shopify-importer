const express = require('express');
const db = require('../db');

const router = express.Router();

// GET dashboard summary stats
router.get('/summary', (req, res) => {
  const totalStores = db.prepare('SELECT COUNT(*) as count FROM stores').get().count;
  const totalImports = db.prepare('SELECT COUNT(*) as count FROM import_jobs').get().count;
  const successCount = db.prepare("SELECT COUNT(*) as count FROM import_jobs WHERE status = 'success'").get().count;
  const failedCount = db.prepare("SELECT COUNT(*) as count FROM import_jobs WHERE status = 'failed'").get().count;
  const runningCount = db.prepare("SELECT COUNT(*) as count FROM import_jobs WHERE status = 'running'").get().count;
  const successRate = totalImports > 0 ? Math.round((successCount / totalImports) * 100) : 0;

  // Last 30 days daily breakdown
  const dailyStats = db.prepare(`
    SELECT
      date(created_at) as date,
      COUNT(*) as total,
      SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
    FROM import_jobs
    WHERE created_at >= datetime('now', '-30 days')
    GROUP BY date(created_at)
    ORDER BY date ASC
  `).all();

  // Source type breakdown
  const sourceStats = db.prepare(`
    SELECT
      source_type,
      COUNT(*) as total,
      SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
    FROM import_jobs
    WHERE source_type IS NOT NULL
    GROUP BY source_type
  `).all();

  // Recent activity (last 10)
  const recentActivity = db.prepare(`
    SELECT j.*, s.name as store_name
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    ORDER BY j.created_at DESC
    LIMIT 10
  `).all();

  res.json({
    totalStores,
    totalImports,
    successCount,
    failedCount,
    runningCount,
    successRate,
    dailyStats,
    sourceStats,
    recentActivity,
  });
});

// GET store-wise report
router.get('/stores', (req, res) => {
  const storeStats = db.prepare(`
    SELECT
      s.id,
      s.name,
      s.url,
      s.created_at,
      s.last_used_at,
      COUNT(j.id) as total_imports,
      SUM(CASE WHEN j.status = 'success' THEN 1 ELSE 0 END) as success_count,
      SUM(CASE WHEN j.status = 'failed' THEN 1 ELSE 0 END) as failed_count,
      SUM(CASE WHEN j.status = 'running' THEN 1 ELSE 0 END) as running_count,
      AVG(CASE WHEN j.status = 'success' THEN j.duration_ms ELSE NULL END) as avg_duration_ms,
      MAX(j.created_at) as last_import_at
    FROM stores s
    LEFT JOIN import_jobs j ON j.store_id = s.id
    GROUP BY s.id
    ORDER BY total_imports DESC
  `).all();

  res.json(storeStats);
});

// GET error analysis
router.get('/errors', (req, res) => {
  const errors = db.prepare(`
    SELECT j.*, s.name as store_name
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    WHERE j.status = 'failed'
    ORDER BY j.created_at DESC
    LIMIT 100
  `).all();

  // Group errors by message pattern
  const errorGroups = {};
  errors.forEach((e) => {
    const msg = e.error_message || 'Unknown error';
    const key = msg.substring(0, 60);
    if (!errorGroups[key]) errorGroups[key] = { message: msg, count: 0, jobs: [] };
    errorGroups[key].count++;
    errorGroups[key].jobs.push(e.id);
  });

  res.json({
    total: errors.length,
    errors,
    errorGroups: Object.values(errorGroups).sort((a, b) => b.count - a.count),
  });
});

// GET import timeline (hourly for last 24h, daily for last 30 days)
router.get('/timeline', (req, res) => {
  const { period = '30d' } = req.query;

  let query;
  if (period === '24h') {
    query = db.prepare(`
      SELECT
        strftime('%Y-%m-%d %H:00', created_at) as period,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
      FROM import_jobs
      WHERE created_at >= datetime('now', '-24 hours')
      GROUP BY strftime('%Y-%m-%d %H:00', created_at)
      ORDER BY period ASC
    `).all();
  } else {
    query = db.prepare(`
      SELECT
        date(created_at) as period,
        COUNT(*) as total,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
      FROM import_jobs
      WHERE created_at >= datetime('now', '-30 days')
      GROUP BY date(created_at)
      ORDER BY period ASC
    `).all();
  }

  res.json(query);
});

// GET CSV export
router.get('/export', (req, res) => {
  const { store_id, status } = req.query;
  let where = [];
  let params = [];

  if (store_id) { where.push('j.store_id = ?'); params.push(store_id); }
  if (status) { where.push('j.status = ?'); params.push(status); }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const jobs = db.prepare(`
    SELECT j.*, s.name as store_name
    FROM import_jobs j
    LEFT JOIN stores s ON s.id = j.store_id
    ${whereClause}
    ORDER BY j.created_at DESC
  `).all(...params);

  const headers = ['ID', 'Store', 'Source URL', 'Source Type', 'Status', 'Product Name', 'Shopify Product ID', 'Variants', 'Images', 'Duration (ms)', 'Error', 'Created At', 'Completed At'];
  const rows = jobs.map((j) => [
    j.id, j.store_name, j.source_url, j.source_type, j.status,
    j.product_name || '', j.shopify_product_id || '',
    j.variant_count, j.image_count, j.duration_ms,
    (j.error_message || '').replace(/,/g, ';'),
    j.created_at, j.completed_at || '',
  ]);

  const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="import-report.csv"');
  res.send(csv);
});

module.exports = router;
