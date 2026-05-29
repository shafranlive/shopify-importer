const axios = require('axios');
const cheerio = require('cheerio');

async function parseWooCommerceProduct(url) {
  // Try WC REST API first
  try {
    const apiResult = await tryWCApi(url);
    if (apiResult) return apiResult;
  } catch (_) {}

  // Fallback: HTML scraping
  return await scrapeWooCommerceHTML(url);
}

async function tryWCApi(url) {
  const urlObj = new URL(url);
  const base = `${urlObj.protocol}//${urlObj.hostname}`;
  // Extract product slug or id from URL
  const segments = urlObj.pathname.split('/').filter(Boolean);
  const slug = segments[segments.length - 1];

  const apiUrl = `${base}/wp-json/wc/v3/products?slug=${slug}`;
  const res = await axios.get(apiUrl, { timeout: 10000 });
  const products = res.data;
  if (!Array.isArray(products) || products.length === 0) return null;

  const p = products[0];
  const allImages = [
    ...(p.images || []).map((img) => img.src),
  ];

  const variants = [];
  if (p.variations && p.variations.length > 0) {
    const varRes = await axios.get(`${base}/wp-json/wc/v3/products/${p.id}/variations?per_page=50`, { timeout: 10000 });
    (varRes.data || []).forEach((v) => {
      variants.push({
        title: (v.attributes || []).map((a) => a.option).join(' / ') || 'Default',
        price: v.price || p.price,
        sku: v.sku,
        images: v.image ? [v.image.src] : allImages.slice(0, 1),
      });
    });
  }

  if (variants.length === 0) {
    variants.push({
      title: 'Default Title',
      price: p.price || '0.00',
      sku: p.sku,
      images: allImages,
    });
  }

  return {
    title: p.name,
    body_html: p.description,
    vendor: p.brands?.[0]?.name || urlObj.hostname,
    product_type: p.categories?.[0]?.name || '',
    tags: (p.tags || []).map((t) => t.name).join(', '),
    options: [],
    variants,
    allImages,
    sourceType: 'woocommerce',
  };
}

async function scrapeWooCommerceHTML(url) {
  const res = await axios.get(url, {
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: 'text/html',
    },
  });

  const $ = cheerio.load(res.data);

  const title =
    $('h1.product_title').text().trim() ||
    $('h1.entry-title').text().trim() ||
    $('h1').first().text().trim();

  const description =
    $('.woocommerce-product-details__short-description').html() ||
    $('#tab-description').html() ||
    $('div.entry-summary p').html() ||
    '';

  const price =
    $('p.price .woocommerce-Price-amount').first().text().replace(/[^0-9.]/g, '') || '0.00';

  const allImages = [];
  $('.woocommerce-product-gallery img').each((_, el) => {
    const src = $(el).attr('data-large_image') || $(el).attr('src');
    if (src && !allImages.includes(src)) allImages.push(src);
  });

  const sku = $('span.sku').text().trim();
  const vendor = $('a[rel="tag"]').first().text().trim() || new URL(url).hostname;

  return {
    title: title || 'Imported Product',
    body_html: description,
    vendor,
    product_type: '',
    tags: '',
    options: [],
    variants: [
      {
        title: 'Default Title',
        price,
        sku,
        images: allImages,
      },
    ],
    allImages,
    sourceType: 'woocommerce',
  };
}

module.exports = { parseWooCommerceProduct };
