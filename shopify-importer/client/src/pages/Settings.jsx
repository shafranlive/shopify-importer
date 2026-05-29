import { useEffect, useState, useCallback } from 'react';
import {
  Package, Image, Database, Shield,
  CheckCircle2, RefreshCw, RotateCcw, Trash2, AlertTriangle,
  ChevronDown, Info,
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Skeleton } from '../components/ui/Skeleton';
import { Modal } from '../components/ui/Modal';
import {
  getSettings, updateSettings, resetSettings, clearHistory, clearAllHistory,
} from '../lib/api';
import { cn } from '../lib/utils';

/* ── small primitives ─────────────────────────────────────────────── */
function SectionHeader({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="p-2 bg-surface-2 border border-border rounded-xl shrink-0 mt-0.5">
        <Icon className="w-4 h-4 text-foreground-2" />
      </div>
      <div>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        <p className="text-xs text-foreground-3 mt-0.5">{description}</p>
      </div>
    </div>
  );
}

function SettingRow({ label, hint, children, className }) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 py-4 border-b border-border last:border-0', className)}>
      <div className="sm:w-56 shrink-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-foreground-3 mt-0.5 leading-relaxed">{hint}</p>}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

/* Pill radio group */
function RadioGroup({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'px-3.5 py-1.5 rounded-xl text-xs font-medium border transition-all',
            value === o.value
              ? 'bg-accent text-accent-fg border-accent'
              : 'bg-surface-2 text-foreground-2 border-border hover:border-border-light hover:text-foreground'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* Toggle switch */
function Toggle({ value, onChange, label }) {
  const on = value === 'true' || value === true;
  return (
    <button
      type="button"
      onClick={() => onChange(on ? 'false' : 'true')}
      className="flex items-center gap-3 group"
    >
      <span
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          width: '40px',
          height: '22px',
          borderRadius: '9999px',
          border: '1px solid',
          flexShrink: 0,
          transition: 'background 0.2s, border-color 0.2s',
          background: on ? 'var(--accent)' : 'var(--surface-3)',
          borderColor: on ? 'var(--accent)' : 'var(--border)',
        }}
      >
        <span
          style={{
            position: 'absolute',
            top: '2px',
            width: '16px',
            height: '16px',
            borderRadius: '9999px',
            background: '#fff',
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
            transition: 'left 0.2s',
            left: on ? '20px' : '2px',
          }}
        />
      </span>
      {label && (
        <span className={cn('text-sm transition-colors', on ? 'text-foreground' : 'text-foreground-3')}>
          {label}
        </span>
      )}
    </button>
  );
}

/* Saved indicator */
function SavedBadge({ show }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 text-xs text-success transition-all duration-300',
      show ? 'opacity-100' : 'opacity-0 pointer-events-none'
    )}>
      <CheckCircle2 className="w-3.5 h-3.5" />
      Saved
    </span>
  );
}

/* ── main page ─────────────────────────────────────────────────────── */
export default function Settings() {
  const [cfg, setCfg]         = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState({});   // { sectionKey: true }
  const [saved, setSaved]     = useState({});   // { sectionKey: true } flash
  const [resetModal, setResetModal]     = useState(false);
  const [clearModal, setClearModal]     = useState(false);
  const [clearingAll, setClearingAll]   = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    getSettings().then(setCfg).finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  // Update a single key locally and auto-save after brief debounce
  const set = (key, value) => {
    setCfg((c) => ({ ...c, [key]: value }));
  };

  // Save a section
  const save = async (sectionKey, keys) => {
    if (!cfg) return;
    setSaving((s) => ({ ...s, [sectionKey]: true }));
    try {
      const patch = {};
      keys.forEach((k) => { patch[k] = cfg[k]; });
      const updated = await updateSettings(patch);
      setCfg(updated);
      setSaved((s) => ({ ...s, [sectionKey]: true }));
      setTimeout(() => setSaved((s) => ({ ...s, [sectionKey]: false })), 2500);
    } finally {
      setSaving((s) => ({ ...s, [sectionKey]: false }));
    }
  };

  const handleReset = async () => {
    setResetModal(false);
    setLoading(true);
    const defaults = await resetSettings();
    setCfg(defaults);
    setLoading(false);
  };

  const handleClearAll = async () => {
    setClearModal(false);
    setClearingAll(true);
    await clearAllHistory();
    setClearingAll(false);
  };

  if (loading || !cfg) {
    return (
      <Page>
        <PageHeader title="Settings" subtitle="Configure default behaviour for all imports" />
        <div className="space-y-4 max-w-3xl">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-4">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-px w-full" />
              {Array.from({ length: 3 }).map((__, j) => (
                <div key={j} className="flex items-start gap-4 py-4 border-b border-border last:border-0">
                  <div className="w-56 space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                  <Skeleton className="h-8 w-48" />
                </div>
              ))}
            </Card>
          ))}
        </div>
      </Page>
    );
  }

  const IMPORT_KEYS   = ['default_product_status', 'duplicate_action', 'auto_retry'];
  const PRODUCT_KEYS  = ['override_vendor', 'append_tags', 'override_product_type', 'inventory_tracking', 'default_quantity', 'oversell_policy'];
  const IMAGE_KEYS    = ['import_images', 'set_variant_thumbnail', 'enable_metafield', 'metafield_namespace', 'metafield_key'];
  const DATA_KEYS     = ['history_retention_days'];

  return (
    <Page>
      <PageHeader
        title="Settings"
        subtitle="Configure default behaviour for all imports"
        actions={
          <Button variant="secondary" size="sm" onClick={() => setResetModal(true)}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </Button>
        }
      />

      <div className="space-y-5 max-w-3xl">

        {/* ── Section 1: Import Defaults ── */}
        <Card>
          <SectionHeader
            icon={Package}
            title="Import Defaults"
            description="Behaviour applied to every new import job"
          />

          <SettingRow
            label="Product status after import"
            hint="Sets the Shopify product status when the import completes"
          >
            <RadioGroup
              value={cfg.default_product_status}
              onChange={(v) => set('default_product_status', v)}
              options={[
                { value: 'draft',   label: 'Draft'   },
                { value: 'active',  label: 'Active'  },
              ]}
            />
          </SettingRow>

          <SettingRow
            label="Duplicate URL action"
            hint="What to do when a URL has been imported to the same store before"
          >
            <RadioGroup
              value={cfg.duplicate_action}
              onChange={(v) => set('duplicate_action', v)}
              options={[
                { value: 'ask',    label: 'Ask every time' },
                { value: 'update', label: 'Always update'  },
                { value: 'new',    label: 'Always create new' },
                { value: 'skip',   label: 'Always skip'   },
              ]}
            />
          </SettingRow>

          <SettingRow
            label="Auto-retry on failure"
            hint="Automatically re-run a failed import job (waits 3s between attempts)"
          >
            <RadioGroup
              value={cfg.auto_retry}
              onChange={(v) => set('auto_retry', v)}
              options={[
                { value: '0', label: 'Off'      },
                { value: '1', label: '1 time'   },
                { value: '2', label: '2 times'  },
                { value: '3', label: '3 times'  },
              ]}
            />
          </SettingRow>

          <div className="pt-3 flex items-center gap-3">
            <Button size="sm" loading={saving.import} onClick={() => save('import', IMPORT_KEYS)}>
              Save
            </Button>
            <SavedBadge show={saved.import} />
          </div>
        </Card>

        {/* ── Section 2: Product Field Overrides ── */}
        <Card>
          <SectionHeader
            icon={Package}
            title="Product Field Overrides"
            description="Force specific values onto every imported product. Leave blank to use source values."
          />

          <SettingRow
            label="Override vendor"
            hint="Leave empty to use the vendor from the source product"
          >
            <input
              className="w-full max-w-xs bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="e.g. My Brand  (empty = use source)"
              value={cfg.override_vendor}
              onChange={(e) => set('override_vendor', e.target.value)}
            />
          </SettingRow>

          <SettingRow
            label="Append tags"
            hint="These tags are added to every imported product alongside source tags"
          >
            <input
              className="w-full max-w-xs bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="e.g. imported, shopify-importer"
              value={cfg.append_tags}
              onChange={(e) => set('append_tags', e.target.value)}
            />
          </SettingRow>

          <SettingRow
            label="Override product type"
            hint="Leave empty to use the type from the source product"
          >
            <input
              className="w-full max-w-xs bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="e.g. Hair Care  (empty = use source)"
              value={cfg.override_product_type}
              onChange={(e) => set('override_product_type', e.target.value)}
            />
          </SettingRow>

          <SettingRow
            label="Inventory tracking"
            hint="Whether Shopify should track stock levels for imported products"
          >
            <RadioGroup
              value={cfg.inventory_tracking}
              onChange={(v) => set('inventory_tracking', v)}
              options={[
                { value: 'false', label: "Don't track" },
                { value: 'true',  label: 'Track inventory' },
              ]}
            />
          </SettingRow>

          {cfg.inventory_tracking === 'true' && (
            <SettingRow
              label="Default stock quantity"
              hint="Applied when inventory is tracked and source has no quantity"
            >
              <input
                type="number"
                min="0"
                className="w-28 bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-border-light"
                value={cfg.default_quantity}
                onChange={(e) => set('default_quantity', e.target.value)}
              />
            </SettingRow>
          )}

          <SettingRow
            label="Oversell policy"
            hint="What happens when stock reaches 0"
          >
            <RadioGroup
              value={cfg.oversell_policy}
              onChange={(v) => set('oversell_policy', v)}
              options={[
                { value: 'deny',     label: 'Stop selling'      },
                { value: 'continue', label: 'Continue selling'  },
              ]}
            />
          </SettingRow>

          <div className="pt-3 flex items-center gap-3">
            <Button size="sm" loading={saving.product} onClick={() => save('product', PRODUCT_KEYS)}>
              Save
            </Button>
            <SavedBadge show={saved.product} />
          </div>
        </Card>

        {/* ── Section 3: Image Pipeline ── */}
        <Card>
          <SectionHeader
            icon={Image}
            title="Image Pipeline"
            description="Control how product images are handled during import"
          />

          <SettingRow
            label="Import all images"
            hint="When off, no images are uploaded at all"
          >
            <Toggle
              value={cfg.import_images}
              onChange={(v) => set('import_images', v)}
              label={cfg.import_images === 'true' ? 'Enabled' : 'Disabled'}
            />
          </SettingRow>

          {cfg.import_images === 'true' && (
            <>
              <SettingRow
                label="Set variant thumbnail"
                hint="First image is linked to the variant as its product thumbnail"
              >
                <Toggle
                  value={cfg.set_variant_thumbnail}
                  onChange={(v) => set('set_variant_thumbnail', v)}
                  label={cfg.set_variant_thumbnail === 'true' ? 'Enabled' : 'Disabled'}
                />
              </SettingRow>

              <SettingRow
                label="Enable theme.gang_media metafield"
                hint="Uploads gallery images to Shopify Files and sets the variant metafield"
              >
                <Toggle
                  value={cfg.enable_metafield}
                  onChange={(v) => set('enable_metafield', v)}
                  label={cfg.enable_metafield === 'true' ? 'Enabled' : 'Disabled'}
                />
              </SettingRow>

              {cfg.enable_metafield === 'true' && (
                <SettingRow
                  label="Metafield namespace.key"
                  hint="Paste the full metafield reference e.g. theme.gang_media"
                >
                  <input
                    className="w-56 bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
                    placeholder="theme.gang_media"
                    value={`${cfg.metafield_namespace || 'theme'}.${cfg.metafield_key || 'gang_media'}`}
                    onChange={(e) => {
                      const val = e.target.value;
                      const dot = val.indexOf('.');
                      if (dot !== -1) {
                        set('metafield_namespace', val.slice(0, dot));
                        set('metafield_key', val.slice(dot + 1));
                      } else {
                        set('metafield_namespace', val);
                        set('metafield_key', '');
                      }
                    }}
                  />
                </SettingRow>
              )}
            </>
          )}

          <div className="pt-3 flex items-center gap-3">
            <Button size="sm" loading={saving.image} onClick={() => save('image', IMAGE_KEYS)}>
              Save
            </Button>
            <SavedBadge show={saved.image} />
          </div>
        </Card>

        {/* ── Section 4: Data & Privacy ── */}
        <Card>
          <SectionHeader
            icon={Database}
            title="Data & Privacy"
            description="Control what data is stored and for how long"
          />

          <SettingRow
            label="Import history retention"
            hint="Jobs older than this are deleted automatically on the next server start"
          >
            <RadioGroup
              value={cfg.history_retention_days}
              onChange={(v) => set('history_retention_days', v)}
              options={[
                { value: '7',  label: '7 days'   },
                { value: '30', label: '30 days'  },
                { value: '90', label: '90 days'  },
                { value: '0',  label: 'Forever'  },
              ]}
            />
          </SettingRow>

          <div className="pt-3 flex items-center gap-3">
            <Button size="sm" loading={saving.data} onClick={() => save('data', DATA_KEYS)}>
              Save
            </Button>
            <SavedBadge show={saved.data} />
          </div>

          {/* Danger zone */}
          <div className="mt-6 pt-5 border-t border-border">
            <p className="text-xs font-semibold text-foreground-2 uppercase tracking-wide mb-4">Danger Zone</p>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 p-4 bg-error/5 border border-error/20 rounded-xl">
                <p className="text-sm font-medium text-foreground mb-1">Clear all history</p>
                <p className="text-xs text-foreground-3 mb-3">
                  Permanently deletes all import jobs, device sessions and system logs. Cannot be undone.
                </p>
                <Button
                  variant="danger"
                  size="sm"
                  loading={clearingAll}
                  onClick={() => setClearModal(true)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Everything
                </Button>
              </div>
            </div>
          </div>
        </Card>

      </div>

      {/* ── Reset defaults modal ── */}
      <Modal open={resetModal} onClose={() => setResetModal(false)} title="Reset to defaults?" size="sm">
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 p-3 bg-warning/10 border border-warning/20 rounded-xl">
            <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <p className="text-sm text-foreground">
              All settings will be reset to factory defaults. Your import history and stores are not affected.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setResetModal(false)} className="flex-1">Cancel</Button>
            <Button onClick={handleReset} className="flex-1">Reset</Button>
          </div>
        </div>
      </Modal>

      {/* ── Clear all history modal ── */}
      <Modal open={clearModal} onClose={() => setClearModal(false)} title="Clear all history?" size="sm">
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3 p-3 bg-error/10 border border-error/20 rounded-xl">
            <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
            <p className="text-sm text-foreground">
              This will permanently delete <strong>all import jobs</strong>, <strong>device sessions</strong>, and <strong>system logs</strong>. This cannot be undone.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setClearModal(false)} className="flex-1">Cancel</Button>
            <Button variant="danger" onClick={handleClearAll} className="flex-1">
              <Trash2 className="w-3.5 h-3.5" />
              Yes, delete everything
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
  );
}
