const express = require('express');
const { scanSupplierSite } = require('../services/scanner');

const router = express.Router();

/**
 * POST /api/scan
 * Body: { url: string, maxProducts?: number }
 * Returns: { products: [], storeType, scannedUrl }
 */
router.post('/', async (req, res) => {
  const { url, maxProducts = 250 } = req.body;
  if (!url) return res.status(400).json({ error: 'url is required' });

  try {
    const result = await scanSupplierSite(url, Math.min(Number(maxProducts) || 250, 500));
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
