/**
 * Supplier website scanner
 * Crawls a given URL (supplier catalogue / category page) and extracts
 * all product links found on that page — up to maxProducts per session.
 *
 * Detection strategy per source:
 *  - Shopify store  → /products.json?page=N (API-native, very reliable)
 *  - WooCommerce    → <a href> links matching /product/ or /?p=
 *  - Generic        → heuristic: links containing /product, /item, /p/, /detail
 */

const axios = require('axios');
const cheerio = require('cheerio');

const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function fetchHtml(url) {
  const res = await axios.get(url, {
    headers: { 'User-Agent': DEFAULT_UA, Accept: 'text/html,application/xhtml+xml' },
    timeout: 20000,
    maxRedirects: 5,
  });
  return res.data;
}

/**
 * Detect if a URL is a Shopify store by checking /products.json
 */
async function isShopifyStore(baseUrl) {
  try {
    const res = await axios.get(`${baseUrl}/products.json?limit=1`, {
      timeout: 8000,
      validateStatus: (s) => s < 500,
    });
    return res.status === 200 && res.data?.products !== undefined;
  } catch {
    return false;
  }
}

/**
 * Scan all pages of a Shopify /products.json endpoint
 */
async function scanShopifyStore(baseUrl, maxProducts = 250) {
  const products = [];
  let page = 1;
  const perPage = 250;

  while (products.length < maxProducts) {
    const res = await axios.get(`${baseUrl}/products.json?limit=${perPage}&page=${page}`, {
      timeout: 15000,
    });
    const batch = res.data?.products || [];
    if (batch.length === 0) break;

    for (const p of batch) {
      if (products.length >= maxProducts) break;
      products.push({
        url: `${baseUrl}/products/${p.handle}`,
        title: p.title,
        image: p.images?.[0]?.src || null,
        price: p.variants?.[0]?.price || null,
        source_type: 'shopify',
      });
    }

    if (batch.length < perPage) break;
    page++;
  }

  return products;
}

/**
 * Scan a WooCommerce category/shop page for product links
 */
async function scanWooCommercePage(pageUrl, maxProducts = 250) {
  const products = [];
  const seenUrls = new Set();
  let currentUrl = pageUrl;
  const baseOrigin = new URL(pageUrl).origin;

  while (products.length < maxProducts) {
    let html;
    try { html = await fetchHtml(currentUrl); } catch { break; }
    const $ = cheerio.load(html);

    // WooCommerce product links — look for links with /product/ in path
    $('a[href]').each((_, el) => {
      if (products.length >= maxProducts) return;
      let href = $(el).attr('href') || '';
      if (!href.startsWith('http')) {
        try { href = new URL(href, baseOrigin).href; } catch { return; }
      }
      if (!href.startsWith(baseOrigin)) return;
      const path = new URL(href).pathname;
      if (!path.match(/\/product[s]?\//i) && !path.match(/\/shop\//i)) return;
      if (seenUrls.has(href)) return;
      seenUrls.add(href);

      // Try to get title/image from surrounding product card
      const $link = $(el);
      const $card = $link.closest('.product, .product-item, .woocommerce-loop-product__link, li[class*="product"]');
      const title = $card.find('.woocommerce-loop-product__title, h2, h3').first().text().trim()
        || $link.attr('title')
        || $link.text().trim()
        || null;
      const image = $card.find('img').first().attr('src') || null;
      const price = $card.find('.price, .woocommerce-Price-amount').first().text().trim() || null;

      products.push({ url: href, title, image, price, source_type: 'woocommerce' });
    });

    // Follow pagination — next page link
    const nextHref = $('a.next, a[rel="next"], .woocommerce-pagination .next, .pagination .next a').first().attr('href');
    if (!nextHref || products.length >= maxProducts) break;
    try {
      currentUrl = new URL(nextHref, baseOrigin).href;
    } catch { break; }
  }

  return products;
}

/**
 * Generic heuristic scraper — finds product-like links on any page
 */
async function scanGenericPage(pageUrl, maxProducts = 250) {
  const products = [];
  const seenUrls = new Set();
  const baseOrigin = new URL(pageUrl).origin;

  let html;
  try { html = await fetchHtml(pageUrl); } catch (err) {
    throw new Error(`Could not fetch page: ${err.message}`);
  }

  const $ = cheerio.load(html);
  const PRODUCT_PATH_RE = /\/(product|item|goods|detail|p|pd|listing|shop|buy)\//i;

  $('a[href]').each((_, el) => {
    if (products.length >= maxProducts) return;
    let href = $(el).attr('href') || '';
    if (href.startsWith('#') || href.startsWith('javascript')) return;
    if (!href.startsWith('http')) {
      try { href = new URL(href, baseOrigin).href; } catch { return; }
    }
    if (!href.startsWith(baseOrigin)) return;
    const path = new URL(href).pathname;
    if (!PRODUCT_PATH_RE.test(path)) return;
    if (seenUrls.has(href)) return;
    seenUrls.add(href);

    const $link = $(el);
    const title = $link.attr('title') || $link.text().trim() || null;
    const $parent = $link.closest('li, article, div[class*="product"], div[class*="item"]');
    const image = $parent.find('img').first().attr('src') || null;

    products.push({ url: href, title: title?.substring(0, 120) || null, image, price: null, source_type: 'unknown' });
  });

  return products;
}

/**
 * Main entry — auto-detect store type and scan
 */
async function scanSupplierSite(pageUrl, maxProducts = 250) {
  let baseUrl;
  try {
    const u = new URL(pageUrl);
    baseUrl = `${u.protocol}//${u.host}`;
  } catch (err) {
    throw new Error(`Invalid URL: ${err.message}`);
  }

  // Try Shopify first (most reliable)
  if (await isShopifyStore(baseUrl)) {
    const products = await scanShopifyStore(baseUrl, maxProducts);
    return { products, storeType: 'shopify', scannedUrl: pageUrl };
  }

  // Try WooCommerce
  const path = new URL(pageUrl).pathname.toLowerCase();
  if (path.includes('/shop') || path.includes('/product-category') || path.includes('/store')) {
    try {
      const products = await scanWooCommercePage(pageUrl, maxProducts);
      if (products.length > 0) {
        return { products, storeType: 'woocommerce', scannedUrl: pageUrl };
      }
    } catch { /* fall through */ }
  }

  // Generic fallback
  const products = await scanGenericPage(pageUrl, maxProducts);
  return { products, storeType: 'generic', scannedUrl: pageUrl };
}

module.exports = { scanSupplierSite };
