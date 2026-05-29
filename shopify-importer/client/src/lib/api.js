import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

const responseCache = new Map();
const DEFAULT_TTL = 15000;

function buildCacheKey(path, params = {}) {
  const sorted = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b));
  return `${path}?${new URLSearchParams(sorted).toString()}`;
}

function withCache(path, params = {}, ttl = DEFAULT_TTL) {
  const key = buildCacheKey(path, params);
  const cached = responseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.value);
  }
  return api.get(path, { params }).then((r) => {
    responseCache.set(key, { value: r.data, expiresAt: Date.now() + ttl });
    return r.data;
  });
}

function clearCache(prefixes = []) {
  if (prefixes.length === 0) {
    responseCache.clear();
    return;
  }
  for (const key of responseCache.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      responseCache.delete(key);
    }
  }
}

// Stores
export const getStores = () => withCache('/stores');
export const getStore = (id) => withCache(`/stores/${id}`);
export const createStore = (data) => api.post('/stores', data).then((r) => {
  clearCache(['/stores', '/reports/summary', '/reports/stores']);
  return r.data;
});
export const updateStore = (id, data) => api.put(`/stores/${id}`, data).then((r) => {
  clearCache(['/stores', '/reports/summary', '/reports/stores']);
  return r.data;
});
export const deleteStore = (id) => api.delete(`/stores/${id}`).then((r) => {
  clearCache(['/stores', '/reports/summary', '/reports/stores']);
  return r.data;
});
export const testStore = (id) => api.post(`/stores/${id}/test`).then((r) => r.data);

// Imports
export const getImports = (params = {}) => withCache('/imports', params, 10000);
export const getImport = (id) => withCache(`/imports/${id}`, {}, 5000);
export const createImports = (data) => api.post('/imports', data).then((r) => {
  clearCache(['/imports', '/reports/summary', '/reports/stores', '/reports/errors', '/reports/timeline', '/logs']);
  return r.data;
});
export const retryImport = (id) => api.post(`/imports/${id}/retry`).then((r) => {
  clearCache(['/imports', '/reports/summary', '/reports/stores', '/reports/errors', '/reports/timeline', '/logs']);
  return r.data;
});
export const deleteImport = (id) => api.delete(`/imports/${id}`).then((r) => {
  clearCache(['/imports', '/reports/summary', '/reports/stores', '/reports/errors', '/reports/timeline']);
  return r.data;
});

// Duplicate check — returns { isDuplicate, sameStore: [], otherStores: [] }
export const checkDuplicate = (store_id, url) =>
  api.get('/imports/check', { params: { store_id, url } }).then((r) => r.data);

// Settings
export const getSettings = () => withCache('/settings', {}, 5000);
export const updateSettings = (data) => api.patch('/settings', data).then((r) => {
  clearCache(['/settings']);
  return r.data;
});
export const resetSettings = () => api.post('/settings/reset').then((r) => {
  clearCache(['/settings']);
  return r.data;
});
export const clearHistory = (days) => api.post('/settings/clear-history', { days }).then((r) => {
  clearCache(['/imports', '/reports', '/devices']);
  return r.data;
});
export const clearAllHistory = () => api.post('/settings/clear-all-history').then((r) => {
  clearCache(['/imports', '/reports', '/devices', '/logs']);
  return r.data;
});

// Detect
export const detectUrls = (urls) => api.post('/detect', { urls }).then((r) => r.data);

// Reports
export const getSummary = () => withCache('/reports/summary');
export const getStoreReports = () => withCache('/reports/stores');
export const getErrors = () => withCache('/reports/errors', {}, 5000);
export const getTimeline = (period) => withCache('/reports/timeline', { period }, 10000);
export const getExportUrl = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return `/api/reports/export${qs ? `?${qs}` : ''}`;
};

// Devices
export const getDeviceSummary   = () => withCache('/devices/summary', {}, 10000);
export const getDevices         = (params = {}) => withCache('/devices', params, 10000);
export const getDeviceDetail    = (id) => withCache(`/devices/${id}`, {}, 5000);
export const getDeviceCountries = () => withCache('/devices/countries', {}, 15000);
export const getDeviceBrowsers  = () => withCache('/devices/browsers', {}, 15000);
export const getDeviceOS        = () => withCache('/devices/os', {}, 15000);
export const getDeviceTypes     = () => withCache('/devices/device-types', {}, 15000);
export const getDeviceActivity  = () => withCache('/devices/activity', {}, 10000);

// Scan
export const scanSite = (url, maxProducts = 250) =>
  api.post('/scan', { url, maxProducts }).then((r) => r.data);

// Logs
export const getLogs = (params = {}) => withCache('/logs', params, 5000);
export const clearLogs = () => api.delete('/logs').then((r) => {
  clearCache(['/logs']);
  return r.data;
});
export const writeLog = (data) => api.post('/logs', data).then((r) => {
  clearCache(['/logs']);
  return r.data;
});
