const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'data.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Migrations
db.exec(`
  CREATE TABLE IF NOT EXISTS stores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    access_token TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    last_used_at TEXT
  );

  CREATE TABLE IF NOT EXISTS import_jobs (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    source_url TEXT NOT NULL,
    source_type TEXT,
    status TEXT DEFAULT 'queued',
    product_name TEXT,
    shopify_product_id TEXT,
    shopify_product_url TEXT,
    error_message TEXT,
    step_log TEXT DEFAULT '[]',
    variant_count INTEGER DEFAULT 0,
    image_count INTEGER DEFAULT 0,
    duration_ms INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    completed_at TEXT,
    FOREIGN KEY (store_id) REFERENCES stores(id)
  );

  CREATE TABLE IF NOT EXISTS store_metafields (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL,
    metafield_definition_id TEXT,
    namespace TEXT,
    key_name TEXT,
    type TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (store_id) REFERENCES stores(id)
  );

  CREATE TABLE IF NOT EXISTS system_logs (
    id TEXT PRIMARY KEY,
    level TEXT NOT NULL,
    context TEXT,
    job_id TEXT,
    store_id TEXT,
    store_name TEXT,
    source_url TEXT,
    message TEXT NOT NULL,
    detail TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS device_sessions (
    id TEXT PRIMARY KEY,
    ip TEXT,
    user_agent TEXT,
    browser TEXT,
    browser_version TEXT,
    os TEXT,
    os_version TEXT,
    device_type TEXT,
    country TEXT,
    country_code TEXT,
    city TEXT,
    region TEXT,
    lat REAL,
    lng REAL,
    timezone TEXT,
    isp TEXT,
    first_seen TEXT DEFAULT (datetime('now')),
    last_seen TEXT DEFAULT (datetime('now')),
    import_count INTEGER DEFAULT 0
  );
`);

// ── Migration: import_jobs device columns ──────────────────────────────────
const ijCols = db.prepare("PRAGMA table_info(import_jobs)").all().map(c => c.name);
if (!ijCols.includes('ip'))           db.exec("ALTER TABLE import_jobs ADD COLUMN ip TEXT");
if (!ijCols.includes('user_agent'))   db.exec("ALTER TABLE import_jobs ADD COLUMN user_agent TEXT");
if (!ijCols.includes('browser'))      db.exec("ALTER TABLE import_jobs ADD COLUMN browser TEXT");
if (!ijCols.includes('os'))           db.exec("ALTER TABLE import_jobs ADD COLUMN os TEXT");
if (!ijCols.includes('device_type'))  db.exec("ALTER TABLE import_jobs ADD COLUMN device_type TEXT");
if (!ijCols.includes('country'))      db.exec("ALTER TABLE import_jobs ADD COLUMN country TEXT");
if (!ijCols.includes('city'))         db.exec("ALTER TABLE import_jobs ADD COLUMN city TEXT");
if (!ijCols.includes('session_id'))        db.exec("ALTER TABLE import_jobs ADD COLUMN session_id TEXT");
if (!ijCols.includes('action'))            db.exec("ALTER TABLE import_jobs ADD COLUMN action TEXT DEFAULT 'new'");
if (!ijCols.includes('target_product_id')) db.exec("ALTER TABLE import_jobs ADD COLUMN target_product_id TEXT");
if (!ijCols.includes('retry_count'))       db.exec("ALTER TABLE import_jobs ADD COLUMN retry_count INTEGER DEFAULT 0");

// ── Migration: device_sessions columns (handles DBs created before this schema) ──
const dsCols = db.prepare("PRAGMA table_info(device_sessions)").all().map(c => c.name);
if (!dsCols.includes('browser_version')) db.exec("ALTER TABLE device_sessions ADD COLUMN browser_version TEXT");
if (!dsCols.includes('os_version'))      db.exec("ALTER TABLE device_sessions ADD COLUMN os_version TEXT");
if (!dsCols.includes('country_code'))    db.exec("ALTER TABLE device_sessions ADD COLUMN country_code TEXT");
if (!dsCols.includes('region'))          db.exec("ALTER TABLE device_sessions ADD COLUMN region TEXT");
if (!dsCols.includes('lat'))             db.exec("ALTER TABLE device_sessions ADD COLUMN lat REAL");
if (!dsCols.includes('lng'))             db.exec("ALTER TABLE device_sessions ADD COLUMN lng REAL");
if (!dsCols.includes('timezone'))        db.exec("ALTER TABLE device_sessions ADD COLUMN timezone TEXT");
if (!dsCols.includes('isp'))             db.exec("ALTER TABLE device_sessions ADD COLUMN isp TEXT");

// ── Publish platforms table ────────────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS publish_platforms (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    platform    TEXT NOT NULL,
    credentials TEXT NOT NULL,
    is_active   INTEGER DEFAULT 1,
    created_at  TEXT DEFAULT (datetime('now')),
    last_used_at TEXT
  );

  CREATE TABLE IF NOT EXISTS publish_jobs (
    id           TEXT PRIMARY KEY,
    platform_id  TEXT NOT NULL,
    source_type  TEXT,
    source_url   TEXT,
    product_name TEXT,
    status       TEXT DEFAULT 'queued',
    platform_product_id TEXT,
    platform_product_url TEXT,
    error_message TEXT,
    created_at   TEXT DEFAULT (datetime('now')),
    completed_at TEXT,
    FOREIGN KEY (platform_id) REFERENCES publish_platforms(id)
  );
`);

// ── Settings table + seed defaults ────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

const SETTING_DEFAULTS = {
  default_product_status: 'draft',
  duplicate_action:       'ask',
  auto_retry:             '0',
  override_vendor:        '',
  append_tags:            '',
  override_product_type:  '',
  inventory_tracking:     'false',
  default_quantity:       '0',
  oversell_policy:        'deny',
  import_images:          'true',
  set_variant_thumbnail:  'true',
  enable_metafield:       'true',
  metafield_namespace:    'theme',
  metafield_key:          'gang_media',
  history_retention_days: '0',
  track_device_sessions:  'true',
};

const _insertDefault = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(SETTING_DEFAULTS)) _insertDefault.run(k, v);

module.exports = db;
module.exports.SETTING_DEFAULTS = SETTING_DEFAULTS;
