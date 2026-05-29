import { useState, useEffect, useRef } from 'react';
import {
  Download, ChevronDown, ChevronUp, CheckCircle2, XCircle,
  Loader2, Clock, AlertCircle, ExternalLink, Play,
  RefreshCw, SkipForward, AlertTriangle, History,
  Monitor, Smartphone, Tablet, MapPin, ArrowRight,
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Textarea, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Skeleton } from '../components/ui/Skeleton';
import { getStores, createImports, detectUrls, checkDuplicate } from '../lib/api';
import { getSourceBadge, formatDuration, formatDate, cn } from '../lib/utils';

/* ── status icons ──────────────────────────────────────────────────── */
const STATUS_ICON = {
  queued:  <Clock className="w-4 h-4 text-foreground-3" />,
  running: <Loader2 className="w-4 h-4 text-info animate-spin" />,
  success: <CheckCircle2 className="w-4 h-4 text-success" />,
  failed:  <XCircle className="w-4 h-4 text-error" />,
};

const STEP_STATUS = {
  success: 'text-success',
  error:   'text-error',
  warning: 'text-warning',
  running: 'text-info',
};

function DeviceIcon({ type }) {
  if (type === 'Mobile') return <Smartphone className="w-3.5 h-3.5" />;
  if (type === 'Tablet') return <Tablet className="w-3.5 h-3.5" />;
  return <Monitor className="w-3.5 h-3.5" />;
}

/* ── single import job row ─────────────────────────────────────────── */
function JobRow({ job, onUpdate }) {
  const [expanded, setExpanded] = useState(false);
  const [liveJob, setLiveJob] = useState(job);
  const [steps, setSteps] = useState([]);
  const esRef = useRef(null);

  useEffect(() => { setLiveJob(job); }, [job]);

  useEffect(() => {
    if (!job?.id) return;
    if (['success', 'failed'].includes(liveJob.status)) return;

    const es = new EventSource(`/api/imports/${job.id}/stream`);
    esRef.current = es;

    es.addEventListener('step', (e) => {
      const data = JSON.parse(e.data);
      setSteps((s) => [...s, data]);
    });
    es.addEventListener('update', (e) => {
      const data = JSON.parse(e.data);
      setLiveJob((j) => ({ ...j, ...data }));
    });
    es.addEventListener('done', (e) => {
      const data = JSON.parse(e.data);
      setLiveJob((j) => ({ ...j, status: data.status }));
      es.close();
      if (onUpdate) onUpdate();
    });

    return () => es.close();
  }, [job?.id]);

  const progress = steps.length > 0
    ? Math.min(Math.round((steps.filter((s) => s.status !== 'running').length / Math.max(steps.length, 5)) * 100), 95)
    : liveJob.status === 'success' ? 100 : liveJob.status === 'failed' ? 100 : 0;

  const isComplete = ['success', 'failed'].includes(liveJob.status);
  const isUpdate   = job.action === 'update';

  return (
    <div className={cn(
      'border border-border rounded-xl overflow-hidden transition-all',
      liveJob.status === 'running' && 'border-info/30',
      liveJob.status === 'success' && 'border-success/20',
      liveJob.status === 'failed'  && 'border-error/20',
    )}>
      {/* Action badge if update */}
      {isUpdate && (
        <div className="px-4 pt-2.5 pb-0 flex items-center gap-1.5">
          <RefreshCw className="w-3 h-3 text-warning" />
          <span className="text-xs text-warning font-medium">Updating existing product</span>
        </div>
      )}

      <div
        className="flex items-center gap-3 p-4 cursor-pointer hover:bg-surface-2/50"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="shrink-0">{STATUS_ICON[liveJob.status] || STATUS_ICON.queued}</div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {liveJob.source_type && (
              <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border shrink-0', getSourceBadge(liveJob.source_type).class)}>
                {getSourceBadge(liveJob.source_type).label}
              </span>
            )}
            <span className="text-sm text-foreground truncate">
              {liveJob.product_name || liveJob.source_url}
            </span>
          </div>
          <p className="text-xs text-foreground-3 truncate">{liveJob.source_url}</p>

          {liveJob.status === 'running' && (
            <div className="mt-2 h-1 bg-surface-3 rounded-full overflow-hidden">
              <div className="h-full bg-accent/80 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
            </div>
          )}
          {steps.length > 0 && liveJob.status === 'running' && (
            <p className="text-xs text-foreground-3 mt-1">{steps[steps.length - 1]?.message}</p>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {liveJob.duration_ms > 0 && (
            <span className="text-xs text-foreground-3">{formatDuration(liveJob.duration_ms)}</span>
          )}
          {liveJob.shopify_product_url && (
            <a href={liveJob.shopify_product_url} target="_blank" rel="noreferrer"
               onClick={(e) => e.stopPropagation()} className="text-foreground-3 hover:text-foreground">
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          {expanded ? <ChevronUp className="w-4 h-4 text-foreground-3" /> : <ChevronDown className="w-4 h-4 text-foreground-3" />}
        </div>
      </div>

      {expanded && (
        <div className="border-t border-border bg-surface-2/30 p-4">
          {steps.length === 0 && liveJob.status === 'queued' && (
            <p className="text-xs text-foreground-3">Waiting in queue...</p>
          )}
          <div className="space-y-1.5">
            {steps.map((step, i) => (
              <div key={i} className="flex items-start gap-2 text-xs font-mono">
                <span className={cn('shrink-0 mt-0.5', STEP_STATUS[step.status] || 'text-foreground-3')}>
                  {step.status === 'success' ? '✓' : step.status === 'error' ? '✗' : step.status === 'warning' ? '⚠' : '→'}
                </span>
                <span className={cn(STEP_STATUS[step.status] || 'text-foreground-2')}>{step.message}</span>
              </div>
            ))}
          </div>
          {liveJob.status === 'failed' && liveJob.error_message && (
            <div className="mt-3 p-3 bg-error/10 border border-error/20 rounded-lg text-xs text-error">
              {liveJob.error_message}
            </div>
          )}
          {liveJob.status === 'success' && (
            <div className="mt-3 p-3 bg-success/10 border border-success/20 rounded-lg text-xs text-success">
              {isUpdate ? 'Product updated in Shopify!' : 'Product successfully imported to Shopify!'}{' '}
              {liveJob.shopify_product_url && (
                <a href={liveJob.shopify_product_url} target="_blank" rel="noreferrer" className="underline ml-1">
                  View in Shopify →
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── duplicate resolution modal ────────────────────────────────────── */
function DuplicateModal({ open, onClose, items, onResolve }) {
  // items = [{ url, sameStore: [], otherStores: [] }, ...]
  // resolutions = { [url]: 'new' | 'update' | 'skip', target_product_id? }
  const [resolutions, setResolutions] = useState({});

  useEffect(() => {
    if (open && items.length > 0) {
      // Default: suggest 'update' for same-store duplicates
      const defaults = {};
      items.forEach(({ url, sameStore }) => {
        defaults[url] = {
          action: 'update',
          target_product_id: sameStore[0]?.shopify_product_id || null,
        };
      });
      setResolutions(defaults);
    }
  }, [open, items]);

  const allResolved = items.every(({ url }) => resolutions[url]);

  const setAction = (url, action, targetProductId = null) => {
    setResolutions((r) => ({ ...r, [url]: { action, target_product_id: targetProductId } }));
  };

  const handleConfirm = () => {
    // Filter out skipped URLs, pass resolved entries to parent
    const resolved = items
      .filter(({ url }) => resolutions[url]?.action !== 'skip')
      .map(({ url }) => ({
        url,
        action: resolutions[url]?.action || 'new',
        target_product_id: resolutions[url]?.target_product_id || null,
      }));
    onResolve(resolved);
    onClose();
  };

  const skippedCount = items.filter(({ url }) => resolutions[url]?.action === 'skip').length;
  const proceedCount = items.length - skippedCount;

  return (
    <Modal open={open} onClose={onClose} title="Duplicate Products Detected" size="lg">
      <div className="p-5 space-y-4">
        {/* Header explanation */}
        <div className="flex items-start gap-3 p-3 bg-warning/10 border border-warning/20 rounded-xl">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-foreground">
              {items.length} URL{items.length !== 1 ? 's have' : ' has'} been imported before
            </p>
            <p className="text-xs text-foreground-3 mt-0.5">
              Choose what to do for each — update the existing product with fresh data, import as a new duplicate, or skip it entirely.
            </p>
          </div>
        </div>

        {/* Per-URL resolution */}
        <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
          {items.map(({ url, sameStore, otherStores }) => {
            const latest = sameStore[0];
            const res = resolutions[url] || {};
            return (
              <div key={url} className="border border-border rounded-xl overflow-hidden">
                {/* URL header */}
                <div className="px-4 py-3 bg-surface-2 border-b border-border">
                  <p className="text-xs font-mono text-foreground-2 truncate">{url}</p>
                </div>

                {/* Previous import info */}
                {latest && (
                  <div className="px-4 py-3 border-b border-border">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate mb-0.5">
                          {latest.product_name || 'Unnamed product'}
                        </p>
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1 text-xs text-foreground-3">
                            <History className="w-3 h-3" />
                            {sameStore.length} import{sameStore.length !== 1 ? 's' : ''} to this store
                          </span>
                          {latest.device_type && (
                            <span className="flex items-center gap-1 text-xs text-foreground-3">
                              <DeviceIcon type={latest.device_type} />
                              {latest.browser} · {latest.os}
                            </span>
                          )}
                          {latest.country && (
                            <span className="flex items-center gap-1 text-xs text-foreground-3">
                              <MapPin className="w-3 h-3" />
                              {[latest.city, latest.country].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-foreground-3 mt-1">Last imported: {formatDate(latest.created_at)}</p>
                      </div>
                      {latest.shopify_product_url && (
                        <a
                          href={latest.shopify_product_url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 flex items-center gap-1 text-xs text-foreground-3 hover:text-foreground border border-border rounded-lg px-2.5 py-1.5"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="hidden sm:inline">View</span>
                        </a>
                      )}
                    </div>

                    {/* Other stores notice */}
                    {otherStores.length > 0 && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-foreground-3">
                        <AlertCircle className="w-3 h-3" />
                        Also imported to: {otherStores.map((o) => o.store_name).filter(Boolean).join(', ')}
                      </div>
                    )}

                    {/* If multiple same-store imports, show count */}
                    {sameStore.length > 1 && (
                      <p className="mt-1.5 text-xs text-foreground-3">
                        + {sameStore.length - 1} earlier import{sameStore.length - 1 !== 1 ? 's' : ''}
                      </p>
                    )}
                  </div>
                )}

                {/* Action picker */}
                <div className="px-4 py-3 flex flex-col sm:flex-row gap-2">
                  {/* Update */}
                  <button
                    onClick={() => setAction(url, 'update', latest?.shopify_product_id)}
                    className={cn(
                      'flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm transition-all text-left',
                      res.action === 'update'
                        ? 'bg-accent/10 border-accent text-foreground'
                        : 'bg-surface-2 border-border text-foreground-3 hover:border-border-light hover:text-foreground'
                    )}
                  >
                    <div className={cn(
                      'w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center',
                      res.action === 'update' ? 'border-accent' : 'border-border'
                    )}>
                      {res.action === 'update' && <div className="w-2 h-2 rounded-full bg-accent" />}
                    </div>
                    <div>
                      <p className="font-medium text-xs leading-tight">Update existing</p>
                      <p className="text-xs text-foreground-3 mt-0.5">Overwrite with fresh data from source</p>
                    </div>
                  </button>

                  {/* New */}
                  <button
                    onClick={() => setAction(url, 'new', null)}
                    className={cn(
                      'flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm transition-all text-left',
                      res.action === 'new'
                        ? 'bg-accent/10 border-accent text-foreground'
                        : 'bg-surface-2 border-border text-foreground-3 hover:border-border-light hover:text-foreground'
                    )}
                  >
                    <div className={cn(
                      'w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center',
                      res.action === 'new' ? 'border-accent' : 'border-border'
                    )}>
                      {res.action === 'new' && <div className="w-2 h-2 rounded-full bg-accent" />}
                    </div>
                    <div>
                      <p className="font-medium text-xs leading-tight">Import as new</p>
                      <p className="text-xs text-foreground-3 mt-0.5">Create a separate duplicate product</p>
                    </div>
                  </button>

                  {/* Skip */}
                  <button
                    onClick={() => setAction(url, 'skip', null)}
                    className={cn(
                      'flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm transition-all text-left',
                      res.action === 'skip'
                        ? 'bg-surface-3 border-border-light text-foreground'
                        : 'bg-surface-2 border-border text-foreground-3 hover:border-border-light hover:text-foreground'
                    )}
                  >
                    <div className={cn(
                      'w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center',
                      res.action === 'skip' ? 'border-border-light' : 'border-border'
                    )}>
                      {res.action === 'skip' && <div className="w-2 h-2 rounded-full bg-foreground-3" />}
                    </div>
                    <div>
                      <p className="font-medium text-xs leading-tight">Skip</p>
                      <p className="text-xs text-foreground-3 mt-0.5">Don't import this URL</p>
                    </div>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer actions */}
        <div className="flex items-center gap-3 pt-1">
          <Button variant="secondary" onClick={onClose} className="shrink-0">
            Cancel
          </Button>
          <Button
            className="flex-1"
            onClick={handleConfirm}
            disabled={proceedCount === 0}
          >
            <ArrowRight className="w-4 h-4" />
            {skippedCount > 0
              ? `Proceed with ${proceedCount} URL${proceedCount !== 1 ? 's' : ''} (skip ${skippedCount})`
              : `Proceed with ${proceedCount} URL${proceedCount !== 1 ? 's' : ''}`
            }
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ── checking overlay for individual URL ───────────────────────────── */
function CheckingRow({ url }) {
  return (
    <div className="flex items-center gap-2 text-xs font-mono text-foreground-3 py-1">
      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
      <span className="truncate">Checking: {url}</span>
    </div>
  );
}

/* ── main page ─────────────────────────────────────────────────────── */
export default function Import() {
  const [stores, setStores] = useState([]);
  const [selectedStore, setSelectedStore] = useState('');
  const [urlsText, setUrlsText] = useState('');
  const [detectedUrls, setDetectedUrls] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  // Duplicate modal state
  const [dupModalOpen, setDupModalOpen] = useState(false);
  const [dupItems, setDupItems] = useState([]);     // items that need resolution
  const [cleanUrls, setCleanUrls] = useState([]);   // urls with no duplicates

  const detectTimer = useRef(null);

  useEffect(() => {
    getStores().then((s) => {
      setStores(s);
      if (s.length > 0) setSelectedStore(s[0].id);
    });
  }, []);

  // Auto-detect source types with debounce
  useEffect(() => {
    clearTimeout(detectTimer.current);
    const urls = urlsText.split('\n').map((u) => u.trim()).filter(Boolean);
    if (urls.length === 0) { setDetectedUrls([]); return; }

    detectTimer.current = setTimeout(() => {
      detectUrls(urls).then(setDetectedUrls).catch(() => {});
    }, 500);
  }, [urlsText]);

  // Check for duplicates, then either launch directly or show modal
  const handleImport = async () => {
    const urls = urlsText.split('\n').map((u) => u.trim()).filter(Boolean);
    if (!selectedStore) { setError('Please select a target store'); return; }
    if (urls.length === 0) { setError('Please enter at least one URL'); return; }

    setError('');
    setChecking(true);

    try {
      // Check all URLs for duplicates in parallel
      const checkResults = await Promise.all(
        urls.map((url) => checkDuplicate(selectedStore, url).then((r) => ({ url, ...r })))
      );

      const duplicates = checkResults.filter((r) => r.isDuplicate);
      const clean = checkResults.filter((r) => !r.isDuplicate).map((r) => ({ url: r.url, action: 'new' }));

      if (duplicates.length === 0) {
        // No duplicates — proceed immediately
        await launchImports(clean);
      } else {
        // Show the resolution modal
        setCleanUrls(clean);
        setDupItems(duplicates.map((r) => ({
          url: r.url,
          sameStore: r.sameStore,
          otherStores: r.otherStores,
        })));
        setDupModalOpen(true);
      }
    } catch (err) {
      // If the check fails, just proceed normally — don't block the import
      const urls2 = urlsText.split('\n').map((u) => u.trim()).filter(Boolean);
      await launchImports(urls2.map((url) => ({ url, action: 'new' })));
    } finally {
      setChecking(false);
    }
  };

  // Called when user resolves the duplicate modal
  const handleDupResolve = async (resolvedItems) => {
    // Merge clean + resolved
    const all = [...cleanUrls, ...resolvedItems];
    await launchImports(all);
  };

  const launchImports = async (entries) => {
    if (entries.length === 0) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await createImports({ store_id: selectedStore, urls: entries });
      setJobs((j) => [
        ...result.jobs.map((job) => ({
          ...job,
          status: 'queued',
          source_url: entries.find((e) => e.url === (job.url || job.source_url))?.url || job.url,
        })),
        ...j,
      ]);
      setUrlsText('');
      setDetectedUrls([]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to start import');
    } finally {
      setSubmitting(false);
    }
  };

  const urlCount = urlsText.split('\n').filter((u) => u.trim()).length;

  return (
    <Page>
      <PageHeader
        title="Import Products"
        subtitle="Paste product URLs from Shopify, WooCommerce, or Amazon"
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* ── Form ── */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <Select
              label="Target Shopify Store"
              value={selectedStore}
              onChange={(e) => setSelectedStore(e.target.value)}
            >
              <option value="">Select a store...</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
            {stores.length === 0 && (
              <p className="text-xs text-warning mt-2">
                No stores connected. <a href="/stores" className="underline">Add a store first →</a>
              </p>
            )}
          </Card>

          <Card>
            <Textarea
              label="Product URLs (one per line)"
              placeholder={`https://store.myshopify.com/products/my-product\nhttps://www.amazon.com/dp/B08N5WRWNW\nhttps://shop.com/product/my-item`}
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              rows={10}
              className="font-mono text-xs"
            />

            {/* Detected URL badges */}
            {detectedUrls.length > 0 && (
              <div className="mt-3 space-y-1.5">
                <p className="text-xs text-foreground-3 uppercase tracking-wide">Detected sources:</p>
                {detectedUrls.map((d, i) => {
                  const badge = getSourceBadge(d.sourceType);
                  return (
                    <div key={i} className="flex items-center gap-2">
                      <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border shrink-0', badge.class)}>
                        {badge.label}
                      </span>
                      <span className="text-xs text-foreground-3 truncate font-mono">
                        {d.url.replace(/^https?:\/\//, '').substring(0, 45)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Checking state */}
            {checking && (
              <div className="mt-3 p-3 bg-surface-2 border border-border rounded-lg space-y-1">
                <p className="text-xs text-foreground-3 mb-2">Checking for duplicates...</p>
                {urlsText.split('\n').filter((u) => u.trim()).map((u, i) => (
                  <CheckingRow key={i} url={u.trim()} />
                ))}
              </div>
            )}

            {error && (
              <div className="mt-3 flex items-center gap-2 p-3 bg-error/10 border border-error/20 rounded-lg text-xs text-error">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {error}
              </div>
            )}

            <div className="mt-4">
              <Button
                className="w-full"
                onClick={handleImport}
                loading={submitting || checking}
                disabled={!selectedStore || !urlsText.trim()}
              >
                <Play className="w-4 h-4" />
                {checking
                  ? 'Checking...'
                  : `Start Import (${urlCount} URL${urlCount !== 1 ? 's' : ''})`
                }
              </Button>
            </div>
          </Card>

          {/* Info card */}
          <Card className="bg-surface-2 border-border-light">
            <p className="text-xs font-semibold text-foreground mb-2">What happens on import:</p>
            <ul className="text-xs text-foreground-3 space-y-1.5">
              <li>→ Checks for previous imports of same URL (duplicate detection)</li>
              <li>→ Auto-detects source (Shopify / WooCommerce / Amazon)</li>
              <li>→ Checks for <code className="text-foreground-2 font-mono">theme.gang_media</code> metafield</li>
              <li>→ All images attached to product media gallery</li>
              <li>→ 1st image → variant thumbnail</li>
              <li>→ Remaining images → <code className="text-foreground-2 font-mono">theme.gang_media</code></li>
              <li>→ Imports: title, description, vendor, type, tags, SKU, barcode, price</li>
              <li>→ Product created as Draft in Shopify</li>
            </ul>
          </Card>
        </div>

        {/* ── Job queue ── */}
        <div className="lg:col-span-3">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-foreground">Import Queue</p>
            {jobs.length > 0 && (
              <p className="text-xs text-foreground-3">
                {jobs.filter((j) => j.status === 'success').length}/{jobs.length} completed
              </p>
            )}
          </div>

          {jobs.length === 0 ? (
            <div className="border-2 border-dashed border-border rounded-xl p-10 sm:p-16 text-center">
              <Download className="w-8 h-8 text-foreground-3 mx-auto mb-3" />
              <p className="text-sm text-foreground-3">Import results will appear here</p>
              <p className="text-xs text-foreground-3 mt-1">Each URL will show live progress</p>
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <JobRow key={job.id} job={job} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Duplicate resolution modal */}
      <DuplicateModal
        open={dupModalOpen}
        onClose={() => setDupModalOpen(false)}
        items={dupItems}
        onResolve={handleDupResolve}
      />
    </Page>
  );
}
