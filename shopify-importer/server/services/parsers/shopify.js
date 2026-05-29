const axios = require('axios');

async function parseShopifyProduct(url) {
  // Normalize URL to get product JSON
  let jsonUrl = url.trim().replace(/\?.*$/, '').replace(/#.*$/, '');
  if (!jsonUrl.endsWith('.json')) {
    jsonUrl = jsonUrl.replace(/\/$/, '') + '.json';
  }

  const res = await axios.get(jsonUrl, {
    timeout: 15000,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ShopifyImporter/1.0)' },
  });

  const p = res.data.product;
  if (!p) throw new Error('No product data found at URL');

  // Build a map of image_id → src and variant_id → [image srcs]
  const imageById = {};
  (p.images || []).forEach((img) => { imageById[img.id] = img.src; });

  const variantImageMap = {};
  (p.images || []).forEach((img) => {
    (img.variant_ids || []).forEach((vid) => {
      if (!variantImageMap[vid]) variantImageMap[vid] = [];
      variantImageMap[vid].push(img.src);
    });
  });

  const allImages = (p.images || []).map((img) => img.src);

  const variants = (p.variants || []).map((v) => {
    // Variant-specific images from variant_ids mapping
    let images = variantImageMap[v.id] || [];

    // Also check featured_image on the variant itself
    if (images.length === 0 && v.featured_image?.src) {
      images = [v.featured_image.src];
    }

    // Fallback: use all product images for single-variant products
    if (images.length === 0 && (p.variants || []).length <= 1) {
      images = allImages;
    }

    return {
      title: v.title,
      price: v.price,
      compare_at_price: v.compare_at_price || null,
      sku: v.sku || '',
      barcode: v.barcode || '',
      weight: v.weight || null,
      weight_unit: v.weight_unit || null,
      option1: v.option1,
      option2: v.option2,
      option3: v.option3,
      inventory_quantity: v.inventory_quantity,
      requires_shipping: v.requires_shipping,
      taxable: v.taxable,
      images,
    };
  });

  return {
    title: p.title,
    body_html: p.body_html,
    vendor: p.vendor,
    product_type: p.product_type,
    tags: Array.isArray(p.tags) ? p.tags.join(', ') : (p.tags || ''),
    options: (p.options || []).map((o) => ({ name: o.name, values: o.values })),
    variants,
    allImages,
    sourceType: 'shopify',
  };
}

module.exports = { parseShopifyProduct };
