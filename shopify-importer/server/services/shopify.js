const axios = require('axios');

function shopifyClient(storeUrl, accessToken) {
  const base = storeUrl.replace(/\/$/, '');
  const api = axios.create({
    baseURL: `${base}/admin/api/2024-01`,
    headers: {
      'X-Shopify-Access-Token': accessToken,
      'Content-Type': 'application/json',
    },
    timeout: 30000,
  });
  return api;
}

async function graphqlRequest(storeUrl, accessToken, query, variables = {}, timeoutMs = 15000) {
  const graphqlUrl = `${storeUrl.replace(/\/$/, '')}/admin/api/2024-01/graphql.json`;
  const res = await axios.post(
    graphqlUrl,
    { query, variables },
    {
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      timeout: timeoutMs,
    }
  );
  if (res.data?.errors?.length > 0) {
    const msg = res.data.errors.map(e => e.message).join('; ');
    throw new Error(`GraphQL error: ${msg}`);
  }
  return res.data;
}

async function testConnection(storeUrl, accessToken) {
  const api = shopifyClient(storeUrl, accessToken);
  const res = await api.get('/shop.json');
  return res.data.shop;
}

// Use GraphQL to check/create the metafield definition — avoids REST 404 issues
async function ensureGangMediaMetafield(storeUrl, accessToken) {
  // Check existing definitions via GraphQL
  const checkQuery = `
    query {
      metafieldDefinitions(first: 250, ownerType: PRODUCTVARIANT) {
        edges {
          node {
            id
            namespace
            key
            type { name }
          }
        }
      }
    }
  `;
  const checkRes = await graphqlRequest(storeUrl, accessToken, checkQuery);
  const defs = (checkRes?.data?.metafieldDefinitions?.edges || []).map((e) => e.node);
  const existing = defs.find((d) => d.namespace === 'theme' && d.key === 'gang_media');
  if (existing) return { definition: { id: existing.id }, created: false };

  // Create it
  const createMutation = `
    mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
      metafieldDefinitionCreate(definition: $definition) {
        createdDefinition {
          id
          namespace
          key
        }
        userErrors { field message }
      }
    }
  `;
  const createRes = await graphqlRequest(storeUrl, accessToken, createMutation, {
    definition: {
      name: 'Variant Gallery Images',
      namespace: 'theme',
      key: 'gang_media',
      type: 'list.file_reference',
      description: 'Only select the images from main gallery',
      ownerType: 'PRODUCTVARIANT',
    },
  });
  const userErrors = createRes?.data?.metafieldDefinitionCreate?.userErrors || [];
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((e) => e.message).join(', '));
  }
  const created = createRes?.data?.metafieldDefinitionCreate?.createdDefinition;
  if (!created) throw new Error('Failed to create metafield definition');
  return { definition: { id: created.id }, created: true };
}

async function createProduct(api, productData) {
  const res = await api.post('/products.json', { product: productData });
  return res.data.product;
}

async function updateProduct(api, productId, productData) {
  // Delete all existing images first so we replace cleanly
  try {
    const imgRes = await api.get(`/products/${productId}/images.json`);
    const existingImages = imgRes.data.images || [];
    for (const img of existingImages) {
      await api.delete(`/products/${productId}/images/${img.id}.json`).catch(() => {});
    }
  } catch (_) {}

  const res = await api.put(`/products/${productId}.json`, { product: { id: productId, ...productData } });
  return res.data.product;
}

async function updateVariant(api, variantId, data) {
  const res = await api.put(`/variants/${variantId}.json`, { variant: data });
  return res.data.variant;
}

// Attach an image URL to a product (optionally link to variant IDs)
async function attachProductImage(api, productId, imageSrc, variantIds = []) {
  const payload = { image: { src: imageSrc } };
  if (variantIds.length > 0) payload.image.variant_ids = variantIds;
  const res = await api.post(`/products/${productId}/images.json`, payload);
  return res.data.image;
}

async function uploadFileToShopify(storeUrl, accessToken, imageUrl, filename) {
  const mutation = `
    mutation fileCreate($files: [FileCreateInput!]!) {
      fileCreate(files: $files) {
        files {
          id
          fileStatus
          ... on MediaImage {
            id
            image { url }
          }
        }
        userErrors { field message }
      }
    }
  `;
  const variables = {
    files: [
      {
        originalSource: imageUrl,
        contentType: 'IMAGE',
        filename: filename || 'image.jpg',
      },
    ],
  };
  const res = await graphqlRequest(storeUrl, accessToken, mutation, variables);
  const userErrors = res?.data?.fileCreate?.userErrors || [];
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((e) => e.message).join(', '));
  }
  const files = res?.data?.fileCreate?.files || [];
  return files[0] || null;
}

async function setVariantMetafield(storeUrl, accessToken, variantGid, fileGids, namespace = 'theme', key = 'gang_media') {
  // variantGid should be the GraphQL GID like "gid://shopify/ProductVariant/12345"
  // fileGids should be GraphQL GIDs like "gid://shopify/MediaImage/67890"
  if (!Array.isArray(fileGids) || fileGids.length === 0) return [];
  const mutation = `
    mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id namespace key value }
        userErrors { field message }
      }
    }
  `;
  const variables = {
    metafields: [
      {
        ownerId: variantGid,
        namespace,
        key,
        type: 'list.file_reference',
        value: JSON.stringify(fileGids),
      },
    ],
  };
  const res = await graphqlRequest(storeUrl, accessToken, mutation, variables);
  const userErrors = res?.data?.metafieldsSet?.userErrors || [];
  if (userErrors.length > 0) {
    throw new Error(userErrors.map((e) => e.message).join(', '));
  }
  return res?.data?.metafieldsSet?.metafields || [];
}

module.exports = {
  shopifyClient,
  testConnection,
  ensureGangMediaMetafield,
  createProduct,
  updateProduct,
  updateVariant,
  attachProductImage,
  uploadFileToShopify,
  setVariantMetafield,
};
