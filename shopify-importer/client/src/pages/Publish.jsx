import { useState, useEffect, useCallback } from 'react';
import {
  Globe, Plus, CheckCircle2, XCircle, Loader2, Trash2,
  ExternalLink, AlertTriangle, RefreshCw, Send, Package,
  ShoppingBag, Zap,
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { Modal } from '../components/ui/Modal';
import { cn, formatDate } from '../lib/utils';

const BASE = '/api';
const http = {
  get:    (p) => fetch(BASE + p).then((r) => r.json()),
  post:   (p, b) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json()),
  delete: (p) => fetch(BASE + p, { method: 'DELETE' }).then((r) => r.json()),
};

const PLATFORM_COLORS = {
  shopify:     'bg-[#96BF48]/10 text-[#96BF48] border-[#96BF48]/20',
  woocommerce: 'bg-[#7F54B3]/10 text-[#a78bda] border-[#7F54B3]/20',
  bigcommerce: 'bg-surface-3 text-foreground-2 border-border',
  wix:         'bg-surface-3 text-foreground-2 border-border',
  squarespace: 'bg-surface-3 text-foreground-2 border-border',
};

const PLATFORM_META = {
  woocommerce:  { label: 'WooCommerce',  icon: '🟣', available: true },
  bigcommerce:  { label: 'BigCommerce',  icon: '⚫', available: true },
  wix:          { label: 'Wix',          icon: '⬛', available: false, note: 'API key approval required' },
  squarespace:  { label: 'Squarespace',  icon: '◼',  available: false, note: 'API key approval required' },
};

const PLATFORM_FIELDS = {
  woocommerce: [
    { key: 'store_url',       label: 'Store URL',         placeholder: 'https://mystore.com' },
    { key: 'consumer_key',    label: 'Consumer Key',      placeholder: 'ck_...' },
    { key: 'consumer_secret', label: 'Consumer Secret',   placeholder: 'cs_...', password: true },
  ],
  bigcommerce: [
    { key: 'store_hash',  label: 'Store Hash',   placeholder: 'abc123xyz' },
    { key: 'access_token', label: 'Access Token', placeholder: '', password: true },
  ],
  wix: [
    { key: 'api_key', label: 'API Key', placeholder: '' },
    { key: 'site_id', label: 'Site ID', placeholder: '' },
  ],
  squarespace: [
    { key: 'api_key',  label: 'API Key',  placeholder: '' },
    { key: 'store_id', label: 'Store ID', placeholder: '' },
  ],
};

function StatusBadge({ status }) {
  const map = {
    success: 'text-success bg-success/10 border-success/20',
    failed:  'text-error bg-error/10 border-error/20',
    running: 'text-info bg-info/10 border-info/20',
    queued:  'text-foreground-2 bg-surface-3 border-border',
  };
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', map[status] || map.queued)}>
      {status === 'running' && <Loader2 className="w-3 h-3 mr-1 animate-spin" />}
      {status}
    </span>
  );
}

export default function Publish() {
  const [platforms, setPlatforms] = useState(null);
  const [jobs, setJobs]           = useState(null);
  const [loading, setLoading]     = useState(true);

  const [addModal, setAddModal]   = useState(false);
  const [pubModal, setPubModal]   = useState(false);

  // Add platform form
  const [apPlatform, setApPlatform] = useState('woocommerce');
  const [apName, setApName]         = useState('');
  const [apCreds, setApCreds]       = useState({});
  const [apTesting, setApTesting]   = useState(false);
  const [apError, setApError]       = useState(null);

  // Publish form
  const [pubPlatformId, setPubPlatformId] = useState('');
  const [pubUrl, setPubUrl]               = useState('');
  const [publishing, setPublishing]       = useState(false);
  const [pubError, setPubError]           = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, j] = await Promise.all([
        http.get('/publish/platforms'),
        http.get('/publish/jobs'),
      ]);
      setPlatforms(Array.isArray(p) ? p : []);
      setJobs(Array.isArray(j) ? j : []);
    } catch { setPlatforms([]); setJobs([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleAddPlatform = async () => {
    if (!apName.trim()) return setApError('Name is required');
    setApTesting(true); setApError(null);
    const res = await http.post('/publish/platforms', { name: apName, platform: apPlatform, credentials: apCreds });
    setApTesting(false);
    if (res.error) return setApError(res.error);
    setAddModal(false);
    setApName(''); setApCreds({});
    load();
  };

  const handleDelete = async (id) => {
    if (!confirm('Remove this platform?')) return;
    await http.delete(`/publish/platforms/${id}`);
    load();
  };

  const handlePublish = async () => {
    if (!pubPlatformId || !pubUrl.trim()) return setPubError('Select a platform and enter a URL');
    setPublishing(true); setPubError(null);
    const res = await http.post('/publish/jobs', { platform_id: pubPlatformId, source_url: pubUrl.trim() });
    setPublishing(false);
    if (res.error) return setPubError(res.error);
    setPubModal(false);
    setPubUrl(''); setPubPlatformId('');
    setTimeout(load, 2000); // reload after 2s to show queued job
  };

  return (
    <Page>
      <PageHeader
        title="Publish to Platforms"
        subtitle="One-click publishing to WooCommerce, BigCommerce, Wix and Squarespace"
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => { setPubModal(true); }}>
              <Send className="w-4 h-4" />
              Publish Product
            </Button>
            <Button size="sm" onClick={() => setAddModal(true)}>
              <Plus className="w-4 h-4" />
              Add Platform
            </Button>
          </div>
        }
      />

      {/* ── Platform cards ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {Object.entries(PLATFORM_META).map(([key, meta]) => (
          <div key={key} className={cn(
            'p-4 rounded-xl border text-center',
            meta.available ? 'bg-surface border-border' : 'bg-surface-2 border-border opacity-60'
          )}>
            <div className="text-2xl mb-2">{meta.icon}</div>
            <p className="text-xs font-semibold text-foreground">{meta.label}</p>
            <p className={cn('text-[10px] mt-1', meta.available ? 'text-success' : 'text-foreground-3')}>
              {meta.available ? '✓ Available' : meta.note}
            </p>
          </div>
        ))}
      </div>

      {/* ── Connected platforms ── */}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="w-4 h-4" />
            Connected Platforms
          </CardTitle>
        </CardHeader>

        {loading ? (
          <SkeletonText lines={3} />
        ) : (platforms || []).length === 0 ? (
          <div className="text-center py-10">
            <Globe className="w-8 h-8 text-foreground-3 mx-auto mb-3" />
            <p className="text-sm text-foreground-2 font-medium">No platforms connected yet</p>
            <p className="text-xs text-foreground-3 mt-1 mb-4">Add WooCommerce or BigCommerce to start publishing</p>
            <Button size="sm" onClick={() => setAddModal(true)}>
              <Plus className="w-4 h-4" />
              Add Platform
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {(platforms || []).map((p) => {
              const meta = PLATFORM_META[p.platform] || { label: p.platform, icon: '◻' };
              return (
                <div key={p.id} className="flex items-center gap-3 p-3 bg-surface-2 border border-border rounded-xl">
                  <span className="text-xl shrink-0">{meta.icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{p.name}</p>
                    <p className="text-xs text-foreground-3">{meta.label}</p>
                  </div>
                  <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', PLATFORM_COLORS[p.platform] || PLATFORM_COLORS.wix)}>
                    {meta.label}
                  </span>
                  {p.last_used_at && (
                    <span className="text-xs text-foreground-3 hidden sm:block">Last used {formatDate(p.last_used_at)}</span>
                  )}
                  <button
                    onClick={() => handleDelete(p.id)}
                    className="p-1.5 rounded-lg text-foreground-3 hover:text-error hover:bg-error/5 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* ── Publish jobs ── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between w-full">
            <CardTitle>Publish History</CardTitle>
            <Button variant="secondary" size="sm" onClick={load}>
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </CardHeader>

        {loading ? (
          <SkeletonText lines={4} />
        ) : (jobs || []).length === 0 ? (
          <p className="text-sm text-foreground-3 py-6 text-center">No publish jobs yet</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left pb-2 text-foreground-3 font-medium">Product</th>
                  <th className="text-left pb-2 text-foreground-3 font-medium hidden sm:table-cell">Platform</th>
                  <th className="text-left pb-2 text-foreground-3 font-medium">Status</th>
                  <th className="text-left pb-2 text-foreground-3 font-medium hidden md:table-cell">Date</th>
                  <th className="text-left pb-2 text-foreground-3 font-medium">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(jobs || []).map((j) => (
                  <tr key={j.id} className="hover:bg-surface-2 transition-colors">
                    <td className="py-2.5 pr-3">
                      <p className="text-foreground font-medium truncate max-w-[180px]">{j.product_name || j.source_url?.substring(0, 40) + '…' || '—'}</p>
                      {j.error_message && <p className="text-error text-[10px] mt-0.5 truncate max-w-[200px]">{j.error_message}</p>}
                    </td>
                    <td className="py-2.5 pr-3 hidden sm:table-cell">
                      <span className={cn('inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium', PLATFORM_COLORS[j.platform_type] || PLATFORM_COLORS.wix)}>
                        {PLATFORM_META[j.platform_type]?.label || j.platform_type}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3"><StatusBadge status={j.status} /></td>
                    <td className="py-2.5 pr-3 text-foreground-3 hidden md:table-cell">{formatDate(j.created_at)}</td>
                    <td className="py-2.5">
                      {j.platform_product_url ? (
                        <a href={j.platform_product_url} target="_blank" rel="noreferrer"
                          className="inline-flex items-center gap-1 text-foreground-2 hover:text-foreground transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── Add platform modal ── */}
      <Modal open={addModal} onClose={() => { setAddModal(false); setApError(null); setApCreds({}); }} title="Connect a Platform">
        <div className="p-5 space-y-4">
          {/* Platform picker */}
          <div>
            <label className="text-xs text-foreground-3 mb-2 block">Platform type</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(PLATFORM_META).map(([key, meta]) => (
                <button
                  key={key}
                  disabled={!meta.available}
                  onClick={() => { setApPlatform(key); setApCreds({}); }}
                  className={cn(
                    'p-3 rounded-xl border text-center transition-all',
                    !meta.available ? 'opacity-40 cursor-not-allowed border-border' :
                    apPlatform === key
                      ? 'border-accent bg-accent/5 ring-1 ring-accent/30'
                      : 'border-border hover:border-border-light hover:bg-surface-2 cursor-pointer'
                  )}
                >
                  <div className="text-xl mb-1">{meta.icon}</div>
                  <p className="text-xs font-medium text-foreground">{meta.label}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Platform name */}
          <div>
            <label className="text-xs text-foreground-3 mb-1.5 block">Connection name</label>
            <input
              className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder={`e.g. My ${PLATFORM_META[apPlatform]?.label} Store`}
              value={apName}
              onChange={(e) => setApName(e.target.value)}
            />
          </div>

          {/* Dynamic credential fields */}
          {(PLATFORM_FIELDS[apPlatform] || []).map((f) => (
            <div key={f.key}>
              <label className="text-xs text-foreground-3 mb-1.5 block">{f.label}</label>
              <input
                type={f.password ? 'password' : 'text'}
                className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm font-mono text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
                placeholder={f.placeholder}
                value={apCreds[f.key] || ''}
                onChange={(e) => setApCreds((c) => ({ ...c, [f.key]: e.target.value }))}
              />
            </div>
          ))}

          {apError && (
            <div className="flex items-start gap-2 p-3 bg-error/5 border border-error/20 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <p className="text-xs text-error">{apError}</p>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button variant="secondary" onClick={() => setAddModal(false)} className="flex-1">Cancel</Button>
            <Button onClick={handleAddPlatform} loading={apTesting} className="flex-1">
              <CheckCircle2 className="w-4 h-4" />
              Test & Connect
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Publish product modal ── */}
      <Modal open={pubModal} onClose={() => { setPubModal(false); setPubError(null); }} title="Publish a Product" size="sm">
        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs text-foreground-3 mb-1.5 block">Target platform</label>
            <select
              className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-border-light"
              value={pubPlatformId}
              onChange={(e) => setPubPlatformId(e.target.value)}
            >
              <option value="">Select a connected platform…</option>
              {(platforms || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {PLATFORM_META[p.platform]?.icon} {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-foreground-3 mb-1.5 block">Source product URL</label>
            <input
              className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="https://source-store.com/products/my-product"
              value={pubUrl}
              onChange={(e) => setPubUrl(e.target.value)}
            />
            <p className="text-[11px] text-foreground-3 mt-1.5">
              Paste any Shopify, WooCommerce, or Amazon product URL
            </p>
          </div>

          {pubError && (
            <div className="flex items-start gap-2 p-3 bg-error/5 border border-error/20 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <p className="text-xs text-error">{pubError}</p>
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setPubModal(false)} className="flex-1">Cancel</Button>
            <Button onClick={handlePublish} loading={publishing} disabled={!pubPlatformId || !pubUrl.trim()} className="flex-1">
              <Send className="w-4 h-4" />
              Publish
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
  );
}
