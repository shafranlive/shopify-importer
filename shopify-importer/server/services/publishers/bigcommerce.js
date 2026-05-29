/**
 * BigCommerce publisher
 * Uses the BigCommerce V2/V3 REST API
 * Requires: store_hash, access_token (X-Auth-Token)
 */
const axios = require('axios');

function bcClient(storeHash, accessToken) {
  return axios.create({
    baseURL: `https://api.bigcommerce.com/stores/${storeHash}/v3`,
    headers: {
      'X-Auth-Token': accessToken,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    timeout: 30000,
  });
}

async function publishToBigCommerce({ storeHash, accessToken, product }) {
  const api = bcClient(storeHash, accessToken);

  const variants = product.variants || [];
  const allImages = product.allImages || [];

  // BigCommerce needs a custom URL / sort order
  const bcPayload = {
    name: product.title || 'Imported Product',
    description: product.body_html || '',
    price: parseFloat(variants[0]?.price || '0'),
    type: 'physical',
    availability: 'available',
    is_visible: false, // draft
    sku: variants[0]?.sku || '',
    brand_name: product.vendor || '',
    categories: [],
    images: allImages.slice(0, 10).map((src, i) => ({
      image_url: src,
      is_thumbnail: i === 0,
      sort_order: i,
    })),
    variants: variants.length > 1
      ? variants.map((v) => ({
          sku: v.sku || '',
          price: parseFloat(v.price || '0'),
          option_values: [
            v.option1 ? { option_display_name: 'Option 1', label: v.option1 } : null,
          ].filter(Boolean),
        }))
      : undefined,
  };

  const res = await api.post('/catalog/products', bcPayload);
  const bcProduct = res.data?.data;

  return {
    platform: 'bigcommerce',
    product_id: String(bcProduct.id),
    product_url: `https://store-${storeHash}.mybigcommerce.com/manage/products/${bcProduct.id}/edit`,
  };
}

async function testBigCommerceConnection({ storeHash, accessToken }) {
  const api = bcClient(storeHash, accessToken);
  const res = await api.get('/store');
  return { ok: true, storeName: res.data?.data?.name };
}

module.exports = { publishToBigCommerce, testBigCommerceConnection };
