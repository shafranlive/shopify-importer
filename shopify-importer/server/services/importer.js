const { v4: uuidv4 } = require('uuid');
const db = require('../db');

// Load all settings as a plain object
function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const s = {};
  for (const r of rows) s[r.key] = r.value;
  return s;
}
function bool(v) { return v === 'true' || v === '1'; }
function num(v, fallback = 0) { const n = parseInt(v, 10); return isNaN(n) ? fallback : n; }
const { emit } = require('../queue');
const {
  shopifyClient,
  ensureGangMediaMetafield,
  createProduct,
  updateProduct,
  attachProductImage,
  uploadFileToShopify,
  setVariantMetafield,
} = require('./shopify');
const { parseShopifyProduct } = require('./parsers/shopify');
const { parseWooCommerceProduct } = require('./parsers/woocommerce');
const { parseAmazonProduct } = require('./parsers/amazon');
const { parseGenericProduct } = require('./parsers/generic');

function detectSourceType(url) {
  try {
    const u = new URL(url);
    const hostname = u.hostname.toLowerCase();
    const path = u.pathname.toLowerCase();

    if (hostname.includes('amazon.') || hostname === 'amzn.to') return 'amazon';
    if (path.includes('/products/') || path.endsWith('.json')) return 'shopify';
    if (path.includes('/shop/') || path.includes('?product=') || hostname.includes('woocommerce')) return 'woocommerce';
    if (path.match(/\/product\//)) return 'woocommerce';

    return 'unknown';
  } catch {
    return 'unknown';
  }
}

function log(jobId, step, status, message, detail) {
  const entry = { step, status, message, ts: new Date().toISOString() };
  const job = db.prepare('SELECT step_log, store_id, source_url FROM import_jobs WHERE id = ?').get(jobId);
  if (job) {
    const logs = JSON.parse(job.step_log || '[]');
    logs.push(entry);
    db.prepare('UPDATE import_jobs SET step_log = ? WHERE id = ?').run(JSON.stringify(logs), jobId);

    if (status === 'error' || status === 'warning') {
      const store = db.prepare('SELECT name FROM stores WHERE id = ?').get(job.store_id);
      db.prepare(`INSERT INTO system_logs (id, level, context, job_id, store_id, store_name, source_url, message, detail, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        uuidv4(),
        status === 'error' ? 'error' : 'warn',
        `import:${step}`,
        jobId,
        job.store_id,
        store?.name || null,
        job.source_url,
        message,
        detail || null,
        new Date().toISOString()
      );
    }
  }
  emit(jobId, 'step', { jobId, ...entry });
}

function updateJob(jobId, fields) {
  const sets = Object.keys(fields).map((k) => `${k} = ?`).join(', ');
  const vals = Object.values(fields);
  db.prepare(`UPDATE import_jobs SET ${sets} WHERE id = ?`).run(...vals, jobId);
  emit(jobId, 'update', { jobId, ...fields });
}

// Convert a numeric Shopify REST ID to a GraphQL GID
function toGid(type, id) {
  return `gid://shopify/${type}/${id}`;
}

async function runImport(jobId) {
  const job = db.prepare('SELECT * FROM import_jobs WHERE id = ?').get(jobId);
  if (!job) return;

  const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(job.store_id);
  if (!store) {
    updateJob(jobId, { status: 'failed', error_message: 'Store not found', completed_at: new Date().toISOString() });
    return;
  }

  const startTime = Date.now();
  updateJob(jobId, { status: 'running' });

  // ── Read settings snapshot for this job ──────────────────────────────────
  const cfg = getSettings();

  try {
    // ── Step 1: Detect source ───────────────────────────────────────────────
    let sourceType = detectSourceType(job.source_url);
    log(jobId, 'detect', 'success', `Detected source type: ${sourceType}`);
    updateJob(jobId, { source_type: sourceType });

    // ── Step 2: Parse product ───────────────────────────────────────────────
    log(jobId, 'fetch', 'running', 'Fetching product data...');
    let productData;
    try {
      if (sourceType === 'shopify') {
        productData = await parseShopifyProduct(job.source_url);
      } else if (sourceType === 'woocommerce') {
        productData = await parseWooCommerceProduct(job.source_url);
      } else if (sourceType === 'amazon') {
        productData = await parseAmazonProduct(job.source_url);
      } else {
        try {
          productData = await parseShopifyProduct(job.source_url);
          sourceType = 'shopify';
        } catch {
          try {
            productData = await parseWooCommerceProduct(job.source_url);
            sourceType = 'woocommerce';
          } catch {
            productData = await parseGenericProduct(job.source_url);
            sourceType = 'generic';
          }
        }
        updateJob(jobId, { source_type: sourceType });
      }
      log(jobId, 'fetch', 'success', `Product parsed: "${productData.title}" — ${productData.variants.length} variant(s), ${productData.allImages.length} image(s)`);
    } catch (err) {
      log(jobId, 'fetch', 'error', `Failed to fetch product: ${err.message}`, err.stack);
      throw err;
    }

    updateJob(jobId, {
      product_name: productData.title,
      variant_count: productData.variants.length,
      image_count: productData.allImages.length,
    });

    // ── Step 3: Connect to Shopify ──────────────────────────────────────────
    log(jobId, 'shopify_connect', 'running', 'Connecting to Shopify store...');
    const api = shopifyClient(store.url, store.access_token);
    log(jobId, 'shopify_connect', 'success', `Connected to ${store.name}`);

    // ── Step 4: Metafield readiness (definition verified on store connect) ───
    const metafieldEnabled = bool(cfg.enable_metafield);
    const mfNamespace = cfg.metafield_namespace?.trim() || 'theme';
    const mfKey       = cfg.metafield_key?.trim()       || 'gang_media';

    let metafieldReady = false;
    if (!metafieldEnabled) {
      log(jobId, 'metafield', 'success', 'Metafield pipeline skipped (disabled in Settings)');
    } else {
      // Check if we already have a cached definition for this store
      const cachedDef = db.prepare(
        "SELECT id FROM store_metafields WHERE store_id = ? AND namespace = ? AND key_name = ? LIMIT 1"
      ).get(store.id, mfNamespace, mfKey);

      if (cachedDef) {
        metafieldReady = true;
        log(jobId, 'metafield', 'success', `Metafield ${mfNamespace}.${mfKey} verified (cached)`);
      } else {
        // Re-verify (handles first import after settings change)
        try {
          const { definition, created } = await ensureGangMediaMetafield(store.url, store.access_token);
          metafieldReady = true;
          if (created) {
            log(jobId, 'metafield', 'success', `Created metafield definition: ${mfNamespace}.${mfKey}`);
          } else {
            log(jobId, 'metafield', 'success', `Metafield ${mfNamespace}.${mfKey} definition verified`);
          }
          db.prepare(`INSERT OR REPLACE INTO store_metafields (id, store_id, metafield_definition_id, namespace, key_name, type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
            .run(uuidv4(), store.id, String(definition.id), mfNamespace, mfKey, 'list.file_reference', new Date().toISOString());
        } catch (err) {
          log(jobId, 'metafield', 'warning', `Could not verify metafield: ${err.message} — gallery metafield will be skipped`, err.stack);
        }
      }
    }

    // ── Step 5: Build product payload ───────────────────────────────────────
    const isUpdate = job.action === 'update' && job.target_product_id;
    const actionLabel = isUpdate ? 'Updating' : 'Creating';
    log(jobId, 'create_product', 'running', `${actionLabel} product in Shopify...`);

    const trackInventory = bool(cfg.inventory_tracking);
    const inventoryPolicy = cfg.oversell_policy === 'continue' ? 'continue' : 'deny';
    const defaultQty = num(cfg.default_quantity, 0);

    const shopifyVariants = productData.variants.map((v) => ({
      title: v.title,
      price: v.price || '0.00',
      compare_at_price: v.compare_at_price || undefined,
      sku: v.sku || '',
      barcode: v.barcode || '',
      weight: v.weight || undefined,
      weight_unit: v.weight_unit || undefined,
      requires_shipping: v.requires_shipping !== undefined ? v.requires_shipping : true,
      taxable: v.taxable !== undefined ? v.taxable : true,
      option1: v.option1 || v.title,
      option2: v.option2 || undefined,
      option3: v.option3 || undefined,
      inventory_management: trackInventory ? 'shopify' : null,
      inventory_policy: inventoryPolicy,
      inventory_quantity: trackInventory ? (v.inventory_quantity ?? defaultQty) : undefined,
    }));

    // Remove undefined keys to keep payload clean
    shopifyVariants.forEach((sv) => {
      Object.keys(sv).forEach((k) => { if (sv[k] === undefined) delete sv[k]; });
    });

    // Apply field overrides from settings
    const resolvedVendor = cfg.override_vendor?.trim()
      ? cfg.override_vendor.trim()
      : (productData.vendor || '');
    const resolvedType = cfg.override_product_type?.trim()
      ? cfg.override_product_type.trim()
      : (productData.product_type || '');
    const sourceTags = productData.tags || '';
    const appendTags = cfg.append_tags?.trim() || '';
    const resolvedTags = [sourceTags, appendTags].filter(Boolean).join(', ');

    const shopifyProductPayload = {
      title: productData.title,
      body_html: productData.body_html || '',
      vendor: resolvedVendor,
      product_type: resolvedType,
      tags: resolvedTags,
      status: cfg.default_product_status || 'draft',
      variants: shopifyVariants,
    };

    if (productData.options && productData.options.length > 0) {
      shopifyProductPayload.options = productData.options;
    }

    let createdProduct;
    try {
      if (isUpdate) {
        createdProduct = await updateProduct(api, job.target_product_id, shopifyProductPayload);
        log(jobId, 'create_product', 'success', `Product updated: ID ${createdProduct.id}`);
      } else {
        createdProduct = await createProduct(api, shopifyProductPayload);
        log(jobId, 'create_product', 'success', `Product created: ID ${createdProduct.id}`);
      }
      updateJob(jobId, {
        shopify_product_id: String(createdProduct.id),
        shopify_product_url: `${store.url}/admin/products/${createdProduct.id}`,
      });
      db.prepare('UPDATE stores SET last_used_at = ? WHERE id = ?').run(new Date().toISOString(), store.id);
    } catch (err) {
      log(jobId, 'create_product', 'error', `Failed to ${isUpdate ? 'update' : 'create'} product: ${err.message}`, err.stack);
      throw err;
    }

    // ── Step 6: Attach ALL images to the product + variant gallery ──────────
    const importImages      = bool(cfg.import_images);
    const setThumbnail      = bool(cfg.set_variant_thumbnail);

    if (!importImages) {
      log(jobId, 'images', 'success', 'Image import disabled in Settings — skipping all images');
    } else {
      const createdVariants = createdProduct.variants || [];

      for (let i = 0; i < createdVariants.length; i++) {
        const variant = createdVariants[i];
        const sourceVariant = productData.variants[i] || productData.variants[0];

        let variantImages = sourceVariant?.images || [];
        if (variantImages.length === 0 && productData.allImages.length > 0) {
          variantImages = productData.allImages;
        }

        if (variantImages.length === 0) {
          log(jobId, `variant_${i + 1}_images`, 'warning', `Variant ${i + 1}: No images found, skipping`);
          continue;
        }

        log(jobId, `variant_${i + 1}_images`, 'running', `Variant ${i + 1}: Attaching ${variantImages.length} image(s)...`);

        // image[0] → variant thumbnail
        if (setThumbnail) {
          try {
            await attachProductImage(api, createdProduct.id, variantImages[0], [variant.id]);
            log(jobId, `variant_${i + 1}_thumbnail`, 'success', `Attached thumbnail for variant ${i + 1}`);
          } catch (err) {
            log(jobId, `variant_${i + 1}_thumbnail`, 'warning', `Could not attach thumbnail: ${err.message}`, err.stack);
          }
        }

        // images[1..n] → product gallery + optionally metafield
        const galleryImages = setThumbnail ? variantImages.slice(1) : variantImages;
        const fileGids = [];

        for (let j = 0; j < galleryImages.length; j++) {
          const imgUrl = galleryImages[j];
          const imgNum = setThumbnail ? j + 2 : j + 1;

          try {
            await attachProductImage(api, createdProduct.id, imgUrl, []);
            log(jobId, `variant_${i + 1}_image_${imgNum}`, 'success', `Attached product image ${imgNum}`);
          } catch (err) {
            log(jobId, `variant_${i + 1}_image_${imgNum}`, 'warning', `Could not attach image ${imgNum}: ${err.message}`, err.stack);
          }

          if (metafieldReady) {
            try {
              const fileResult = await uploadFileToShopify(
                store.url, store.access_token, imgUrl,
                `variant-${variant.id}-gallery-${j + 1}.jpg`
              );
              if (fileResult?.id) {
                fileGids.push(fileResult.id);
                log(jobId, `variant_${i + 1}_file_${j + 1}`, 'success', `Uploaded to Files: gallery image ${j + 1}`);
              }
            } catch (err) {
              log(jobId, `variant_${i + 1}_file_${j + 1}`, 'warning', `File upload failed: ${err.message}`, err.stack);
            }
          }
        }

        if (metafieldReady && fileGids.length > 0) {
          try {
            const variantGid = toGid('ProductVariant', variant.id);
            await setVariantMetafield(store.url, store.access_token, variantGid, fileGids, mfNamespace, mfKey);
            log(jobId, `variant_${i + 1}_metafield`, 'success', `Set ${mfNamespace}.${mfKey} with ${fileGids.length} image(s)`);
          } catch (err) {
            log(jobId, `variant_${i + 1}_metafield`, 'warning', `Could not set metafield: ${err.message}`, err.stack);
          }
        }
      }
    }

    // ── Done ────────────────────────────────────────────────────────────────
    const duration = Date.now() - startTime;
    updateJob(jobId, {
      status: 'success',
      completed_at: new Date().toISOString(),
      duration_ms: duration,
    });
    log(jobId, 'complete', 'success', `Import completed in ${(duration / 1000).toFixed(1)}s`);
    emit(jobId, 'done', { jobId, status: 'success' });

  } catch (err) {
    const duration = Date.now() - startTime;
    const maxRetry = num(cfg.auto_retry, 0);
    const retryCount = num(job.retry_count, 0);

    if (maxRetry > 0 && retryCount < maxRetry) {
      // Auto-retry — increment counter and re-queue
      db.prepare("UPDATE import_jobs SET status = 'queued', retry_count = ?, step_log = '[]', error_message = NULL WHERE id = ?")
        .run(retryCount + 1, jobId);
      log(jobId, 'retry', 'warning', `Auto-retrying (attempt ${retryCount + 1}/${maxRetry})...`);
      emit(jobId, 'update', { jobId, status: 'queued' });
      setTimeout(() => runImport(jobId), 3000);
    } else {
      updateJob(jobId, {
        status: 'failed',
        error_message: err.message,
        completed_at: new Date().toISOString(),
        duration_ms: duration,
      });
      log(jobId, 'error', 'error', `Import failed: ${err.message}`, err.stack);
      emit(jobId, 'done', { jobId, status: 'failed', error: err.message });
    }
  }
}

module.exports = { runImport, detectSourceType };
