const axios = require('axios');
const cheerio = require('cheerio');

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
];

function randomUA() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

async function parseAmazonProduct(url) {
  // Clean the URL
  const cleanUrl = normalizeAmazonUrl(url);

  let html;
  try {
    const res = await axios.get(cleanUrl, {
      timeout: 20000,
      headers: {
        'User-Agent': randomUA(),
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        Connection: 'keep-alive',
        'Cache-Control': 'max-age=0',
        'Upgrade-Insecure-Requests': '1',
      },
    });
    html = res.data;
  } catch (err) {
    throw new Error(`Failed to fetch Amazon page: ${err.message}`);
  }

  const $ = cheerio.load(html);

  // Check for CAPTCHA/bot block
  if ($('#captchacharacters').length || $('title').text().toLowerCase().includes('robot')) {
    throw new Error('Amazon bot detection triggered. Please try again later or use a different IP.');
  }

  const title =
    $('#productTitle').text().trim() ||
    $('h1#title').text().trim() ||
    $('h1.a-size-large').text().trim();

  if (!title) throw new Error('Could not parse product title — Amazon may have blocked the request');

  // Price
  const price =
    $('.a-price .a-offscreen').first().text().replace(/[^0-9.]/g, '') ||
    $('#priceblock_ourprice').text().replace(/[^0-9.]/g, '') ||
    $('#priceblock_dealprice').text().replace(/[^0-9.]/g, '') ||
    '0.00';

  // Description
  const description =
    $('#productDescription').html() ||
    $('#feature-bullets').html() ||
    $('div[data-feature-name="productDescription"]').html() ||
    '';

  // Brand / vendor
  const vendor =
    $('#bylineInfo').text().replace('Visit the', '').replace('Store', '').replace('Brand:', '').trim() ||
    $('#brand').text().trim() ||
    'Amazon';

  // Images
  const allImages = [];

  // Try to extract from page JSON data
  const scriptContent = $('script').map((_, el) => $(el).html()).get().join('\n');
  const imgJsonMatch = scriptContent.match(/"hiRes"\s*:\s*"(https:[^"]+)"/g);
  if (imgJsonMatch) {
    imgJsonMatch.forEach((m) => {
      const imgUrl = m.match(/"hiRes"\s*:\s*"(https:[^"]+)"/)?.[1];
      if (imgUrl && !allImages.includes(imgUrl)) allImages.push(imgUrl);
    });
  }

  // Fallback: scrape image elements
  if (allImages.length === 0) {
    $('#imgTagWrappingLink img, #landingImage, #main-image').each((_, el) => {
      const src =
        $(el).attr('data-old-hires') ||
        $(el).attr('data-a-dynamic-image') ||
        $(el).attr('src');
      if (src && src.startsWith('https') && !allImages.includes(src)) {
        allImages.push(src);
      }
    });

    $('#altImages img').each((_, el) => {
      const src =
        $(el).attr('data-old-hires') ||
        $(el).attr('src');
      if (src && src.includes('amazon') && !src.includes('sprite') && !allImages.includes(src)) {
        // Convert thumbnail URL to full size
        const fullSrc = src.replace(/\._[^.]+_\./, '.');
        allImages.push(fullSrc);
      }
    });
  }

  // ASIN
  const asinMatch = cleanUrl.match(/\/dp\/([A-Z0-9]{10})/);
  const asin = asinMatch ? asinMatch[1] : '';

  return {
    title,
    body_html: description,
    vendor,
    product_type: '',
    tags: asin ? `amazon, asin-${asin}` : 'amazon',
    options: [],
    variants: [
      {
        title: 'Default Title',
        price,
        sku: asin,
        images: allImages,
      },
    ],
    allImages,
    sourceType: 'amazon',
  };
}

function normalizeAmazonUrl(url) {
  try {
    const u = new URL(url);
    const asinMatch = url.match(/\/dp\/([A-Z0-9]{10})/);
    if (asinMatch) {
      return `${u.protocol}//${u.hostname}/dp/${asinMatch[1]}`;
    }
    return url;
  } catch {
    return url;
  }
}

module.exports = { parseAmazonProduct };
