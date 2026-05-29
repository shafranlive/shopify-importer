/**
 * WooCommerce publisher
 * Uses the WC REST API v3
 * Requires: store_url, consumer_key, consumer_secret
 */
const axios = require('axios');

async function publishToWooCommerce({ storeUrl, consumerKey, consumerSecret, product }) {
  const base = storeUrl.replace(/\/$/, '');
  const api = axios.create({
    baseURL: `${base}/wp-json/wc/v3`,
    auth: { username: consumerKey, password: consumerSecret },
    timeout: 30000,
  });

  // Build WC payload
  const variants = product.variants || [];
  const allImages = product.allImages || [];

  const wcImages = allImages.slice(0, 20).map((src) => ({ src }));

  const wcPayload = {
    name: product.title || 'Imported Product',
    description: product.body_html || '',
    sku: variants[0]?.sku || '',
    regular_price: String(variants[0]?.price || '0'),
    status: 'draft',
    images: wcImages,
    tags: (product.tags || '').split(',').map((t) => ({ name: t.trim() })).filter((t) => t.name),
    type: variants.length > 1 ? 'variable' : 'simple',
  };

  if (product.vendor) wcPayload.brands = [{ name: product.vendor }];

  // For variable products add attributes + variations
  if (variants.length > 1 && product.options?.length > 0) {
    wcPayload.attributes = product.options.map((opt, i) => ({
      id: 0,
      name: opt.name,
      position: i,
      visible: true,
      variation: true,
      options: opt.values,
    }));
  }

  const created = await api.post('/products', wcPayload);
  const wcProduct = created.data;

  // Create variations
  if (variants.length > 1) {
    for (const v of variants) {
      await api.post(`/products/${wcProduct.id}/variations`, {
        sku: v.sku || '',
        regular_price: String(v.price || '0'),
        attributes: [
          v.option1 ? { name: product.options?.[0]?.name || 'Option 1', option: v.option1 } : null,
          v.option2 ? { name: product.options?.[1]?.name || 'Option 2', option: v.option2 } : null,
          v.option3 ? { name: product.options?.[2]?.name || 'Option 3', option: v.option3 } : null,
        ].filter(Boolean),
      }).catch(() => {}); // best-effort per variation
    }
  }

  return {
    platform: 'woocommerce',
    product_id: String(wcProduct.id),
    product_url: wcProduct.permalink || `${base}/wp-admin/post.php?post=${wcProduct.id}&action=edit`,
  };
}

async function testWooCommerceConnection({ storeUrl, consumerKey, consumerSecret }) {
  const base = storeUrl.replace(/\/$/, '');
  const res = await axios.get(`${base}/wp-json/wc/v3/system_status`, {
    auth: { username: consumerKey, password: consumerSecret },
    timeout: 10000,
  });
  return { ok: true, version: res.data?.environment?.wp_version };
}

module.exports = { publishToWooCommerce, testWooCommerceConnection };
