const express = require('express');
const { detectSourceType } = require('../services/importer');

const router = express.Router();

// POST detect source type for a list of URLs
router.post('/', (req, res) => {
  const { urls } = req.body;
  if (!urls || !Array.isArray(urls)) {
    return res.status(400).json({ error: 'urls[] is required' });
  }
  const results = urls.map((url) => ({
    url,
    sourceType: detectSourceType(url.trim()),
  }));
  res.json(results);
});

module.exports = router;
