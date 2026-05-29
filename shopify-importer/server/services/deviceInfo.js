const { UAParser } = require('ua-parser-js');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

// Simple in-memory geo cache to avoid hitting API on every request (keyed by IP)
const geoCache = new Map();

function extractIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first) return first;
  }
  return (
    req.headers['x-real-ip'] ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    req.ip ||
    '127.0.0.1'
  ).replace('::ffff:', ''); // strip IPv4-mapped IPv6 prefix
}

function parseUserAgent(uaString) {
  if (!uaString) return { browser: 'Unknown', browserVersion: '', os: 'Unknown', osVersion: '', deviceType: 'Desktop' };
  const parser = new UAParser(uaString);
  const result = parser.getResult();

  const browser = result.browser?.name || 'Unknown';
  const browserVersion = result.browser?.version?.split('.')[0] || '';
  const os = result.os?.name || 'Unknown';
  const osVersion = result.os?.version || '';
  const deviceType =
    result.device?.type === 'mobile' ? 'Mobile' :
    result.device?.type === 'tablet' ? 'Tablet' :
    'Desktop';

  return { browser, browserVersion, os, osVersion, deviceType };
}

async function getGeoInfo(ip) {
  // Skip loopback / private IPs
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip.startsWith('192.168.') || ip.startsWith('10.') || ip.startsWith('172.')) {
    return { country: 'Local', countryCode: 'LO', city: 'Localhost', region: '', lat: null, lng: null, timezone: '', isp: 'Local Network' };
  }

  if (geoCache.has(ip)) return geoCache.get(ip);

  try {
    // ip-api.com — free, no API key needed, 45 req/min
    const res = await axios.get(`http://ip-api.com/json/${ip}?fields=status,country,countryCode,regionName,city,lat,lon,timezone,isp`, {
      timeout: 5000,
    });
    const d = res.data;
    if (d.status === 'success') {
      const geo = {
        country: d.country || '',
        countryCode: d.countryCode || '',
        city: d.city || '',
        region: d.regionName || '',
        lat: d.lat || null,
        lng: d.lon || null,
        timezone: d.timezone || '',
        isp: d.isp || '',
      };
      geoCache.set(ip, geo);
      // Expire cache after 1 hour
      setTimeout(() => geoCache.delete(ip), 3600 * 1000);
      return geo;
    }
  } catch (_) {}

  return { country: '', countryCode: '', city: '', region: '', lat: null, lng: null, timezone: '', isp: '' };
}

async function captureDeviceInfo(req) {
  const ip = extractIp(req);
  const uaString = req.headers['user-agent'] || '';
  const ua = parseUserAgent(uaString);
  const geo = await getGeoInfo(ip);
  return { ip, uaString, ...ua, ...geo };
}

async function upsertSession(info) {
  const existing = db.prepare('SELECT * FROM device_sessions WHERE ip = ?').get(info.ip);
  if (existing) {
    db.prepare(`
      UPDATE device_sessions
      SET last_seen = ?, browser = ?, os = ?, os_version = ?, device_type = ?,
          country = ?, country_code = ?, city = ?, region = ?, lat = ?, lng = ?,
          timezone = ?, isp = ?, import_count = import_count + 1
      WHERE ip = ?
    `).run(
      new Date().toISOString(),
      info.browser, info.os, info.osVersion, info.deviceType,
      info.country, info.countryCode, info.city, info.region,
      info.lat, info.lng, info.timezone, info.isp,
      info.ip
    );
    return existing.id;
  } else {
    const id = uuidv4();
    db.prepare(`
      INSERT INTO device_sessions
        (id, ip, user_agent, browser, browser_version, os, os_version, device_type,
         country, country_code, city, region, lat, lng, timezone, isp,
         first_seen, last_seen, import_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), 1)
    `).run(
      id, info.ip, info.uaString,
      info.browser, info.browserVersion, info.os, info.osVersion, info.deviceType,
      info.country, info.countryCode, info.city, info.region,
      info.lat, info.lng, info.timezone, info.isp
    );
    return id;
  }
}

module.exports = { captureDeviceInfo, upsertSession };
