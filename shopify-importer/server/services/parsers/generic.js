const axios = require('axios');
const cheerio = require('cheerio');

async function parseGenericProduct(url) {
  const res = await axios.get(url, {
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      Accept: 'text/html',
    },
  });

  const $ = cheerio.load(res.data);

  // Try Open Graph tags first
  const ogTitle = $('meta[property="og:title"]').attr('content');
  const ogDesc = $('meta[property="og:description"]').attr('content');
  const ogImage = $('meta[property="og:image"]').attr('content');
  const ogPrice =
    $('meta[property="product:price:amount"]').attr('content') ||
    $('meta[property="og:price:amount"]').attr('content');
  const ogSiteName = $('meta[property="og:site_name"]').attr('content');

  const title =
    ogTitle ||
    $('h1').first().text().trim() ||
    $('title').text().trim() ||
    'Imported Product';

  const description = ogDesc || $('meta[name="description"]').attr('content') || '';
  const price = ogPrice || '0.00';
  const vendor = ogSiteName || new URL(url).hostname;

  const allImages = [];
  if (ogImage) allImages.push(ogImage);

  // Collect additional images
  $('img').each((_, el) => {
    const src = $(el).attr('src');
    if (src && src.startsWith('http') && !allImages.includes(src)) {
      allImages.push(src);
    }
  });

  return {
    title,
    body_html: `<p>${description}</p>`,
    vendor,
    product_type: '',
    tags: 'imported',
    options: [],
    variants: [
      {
        title: 'Default Title',
        price,
        sku: '',
        images: allImages.slice(0, 10),
      },
    ],
    allImages: allImages.slice(0, 10),
    sourceType: 'generic',
  };
}

module.exports = { parseGenericProduct };
