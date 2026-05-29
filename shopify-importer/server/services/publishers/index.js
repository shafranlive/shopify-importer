/**
 * Multi-platform publisher entry point
 * Dispatches to the correct publisher based on platform type
 */
const { publishToWooCommerce, testWooCommerceConnection } = require('./woocommerce');
const { publishToBigCommerce, testBigCommerceConnection } = require('./bigcommerce');

const PLATFORMS = {
  woocommerce:  { label: 'WooCommerce',  icon: '🟣', fields: ['store_url', 'consumer_key', 'consumer_secret'] },
  bigcommerce:  { label: 'BigCommerce',  icon: '⚫', fields: ['store_hash', 'access_token'] },
  wix:          { label: 'Wix',          icon: '⬛', fields: ['api_key', 'site_id'] },
  squarespace:  { label: 'Squarespace',  icon: '◼',  fields: ['api_key', 'store_id'] },
  shopify:      { label: 'Shopify',      icon: '🟢', fields: ['store_url', 'access_token'] },
};

async function testPlatformConnection(platform, credentials) {
  switch (platform) {
    case 'woocommerce': return testWooCommerceConnection(credentials);
    case 'bigcommerce': return testBigCommerceConnection(credentials);
    // Wix and Squarespace return "not yet available" — placeholder for future integration
    case 'wix':
    case 'squarespace':
      return { ok: false, error: `${PLATFORMS[platform].label} API publishing requires an approved API key. Coming soon.` };
    default:
      throw new Error(`Unknown platform: ${platform}`);
  }
}

async function publishProduct(platform, credentials, product) {
  switch (platform) {
    case 'woocommerce': return publishToWooCommerce({ ...credentials, product });
    case 'bigcommerce': return publishToBigCommerce({ ...credentials, product });
    case 'wix':
    case 'squarespace':
      throw new Error(`${PLATFORMS[platform].label} publishing is not yet available — API key approval required`);
    default:
      throw new Error(`Unknown platform: ${platform}`);
  }
}

module.exports = { PLATFORMS, testPlatformConnection, publishProduct };
