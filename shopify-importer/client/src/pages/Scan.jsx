import { useState, useCallback } from 'react';
import {
  Globe, Search, Package, CheckCircle2, XCircle, Loader2,
  ChevronDown, ChevronUp, ShoppingBag, AlertTriangle, ArrowRight,
  List, LayoutGrid, Tag, Image as ImageIcon,
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { Modal } from '../components/ui/Modal';
import { scanSite, getStores, createImports } from '../lib/api';
import { getSourceBadge, cn } from '../lib/utils';

const SOURCE_LABELS = { shopify: 'Shopify', woocommerce: 'WooCommerce', generic: 'Generic', unknown: 'Unknown' };

function ProductCard({ product, selected, onToggle }) {
  return (
    <div
      onClick={onToggle}
      className={cn(
        'relative flex gap-3 p-3 rounded-xl border cursor-pointer transition-all select-none',
        selected
          ? 'border-accent bg-accent/5 ring-1 ring-accent/30'
          : 'border-border bg-surface hover:border-border-light hover:bg-surface-2'
      )}
    >
      {/* Checkbox */}
      <div className={cn(
        'absolute top-2.5 right-2.5 w-4 h-4 rounded border-2 flex items-center justify-center transition-all shrink-0',
        selected ? 'bg-accent border-accent' : 'border-border-light bg-surface-2'
      )}>
        {selected && <CheckCircle2 className="w-3 h-3 text-accent-fg" />}
      </div>

      {/* Thumbnail */}
      <div className="w-14 h-14 rounded-lg bg-surface-3 border border-border overflow-hidden shrink-0">
        {product.image
          ? <img src={product.image} alt={product.title || ''} className="w-full h-full object-cover" loading="lazy" onError={(e) => { e.target.style.display='none'; }} />
          : <div className="w-full h-full flex items-center justify-center"><ImageIcon className="w-5 h-5 text-foreground-3" /></div>
        }
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0 pr-6">
        <p className="text-xs font-medium text-foreground line-clamp-2 leading-snug">
          {product.title || 'Unknown product'}
        </p>
        {product.price && (
          <p className="text-xs text-foreground-3 mt-1">{product.price}</p>
        )}
        <p className="text-[10px] text-foreground-3 mt-1 truncate">{product.url}</p>
      </div>
    </div>
  );
}

function ProductRow({ product, selected, onToggle }) {
  return (
    <div
      onClick={onToggle}
      className={cn(
        'flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-all select-none',
        selected
          ? 'border-accent bg-accent/5'
          : 'border-transparent hover:border-border hover:bg-surface-2'
      )}
    >
      <div className={cn(
        'w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-all',
        selected ? 'bg-accent border-accent' : 'border-border-light'
      )}>
        {selected && <CheckCircle2 className="w-3 h-3 text-accent-fg" />}
      </div>
      <div className="w-8 h-8 rounded-md bg-surface-3 border border-border overflow-hidden shrink-0">
        {product.image
          ? <img src={product.image} alt="" className="w-full h-full object-cover" loading="lazy" onError={(e) => { e.target.style.display='none'; }} />
          : <div className="w-full h-full flex items-center justify-center"><Package className="w-3.5 h-3.5 text-foreground-3" /></div>
        }
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-foreground truncate">{product.title || 'Unknown product'}</p>
        <p className="text-[10px] text-foreground-3 truncate">{product.url}</p>
      </div>
      {product.price && <span className="text-xs text-foreground-3 shrink-0">{product.price}</span>}
    </div>
  );
}

export default function Scan() {
  const [siteUrl, setSiteUrl]         = useState('');
  const [maxProducts, setMaxProducts] = useState(250);
  const [scanning, setScanning]       = useState(false);
  const [scanResult, setScanResult]   = useState(null);
  const [scanError, setScanError]     = useState(null);

  const [selected, setSelected]       = useState(new Set());
  const [search, setSearch]           = useState('');
  const [viewMode, setViewMode]       = useState('grid'); // 'grid' | 'list'

  const [stores, setStores]           = useState(null);
  const [storeId, setStoreId]         = useState('');
  const [importing, setImporting]     = useState(false);
  const [importModal, setImportModal] = useState(false);
  const [importDone, setImportDone]   = useState(null);

  const handleScan = async () => {
    if (!siteUrl.trim()) return;
    setScanResult(null);
    setScanError(null);
    setSelected(new Set());
    setScanning(true);
    try {
      const result = await scanSite(siteUrl.trim(), maxProducts);
      setScanResult(result);
    } catch (err) {
      setScanError(err?.response?.data?.error || err.message || 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const loadStores = useCallback(async () => {
    if (stores) return;
    try { setStores(await getStores()); } catch { setStores([]); }
  }, [stores]);

  const toggleProduct = (url) => {
    setSelected((s) => {
      const next = new Set(s);
      next.has(url) ? next.delete(url) : next.add(url);
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(filteredProducts.map((p) => p.url)));
  };
  const selectNone = () => setSelected(new Set());

  const filteredProducts = (scanResult?.products || []).filter((p) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (p.title || '').toLowerCase().includes(q) || p.url.toLowerCase().includes(q);
  });

  const handleOpenImport = async () => {
    await loadStores();
    setImportModal(true);
  };

  const handleImport = async () => {
    if (!storeId || selected.size === 0) return;
    setImporting(true);
    try {
      const urls = [...selected];
      const result = await createImports({ store_id: storeId, urls });
      setImportDone(result.jobs?.length || 0);
      setImportModal(false);
      setSelected(new Set());
    } catch (err) {
      alert(err?.response?.data?.error || err.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const badge = scanResult ? getSourceBadge(scanResult.storeType) : null;

  return (
    <Page>
      <PageHeader
        title="Supplier Scanner"
        subtitle="Scan any store or supplier page and bulk-import all products in one session"
      />

      {/* ── Scan form ── */}
      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="w-4 h-4" />
            Scan a Supplier Website
          </CardTitle>
        </CardHeader>
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="text-xs text-foreground-3 mb-1.5 block">Supplier / Store URL</label>
              <input
                className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light transition-colors"
                placeholder="https://example-supplier.com/shop  or  https://mystore.myshopify.com"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleScan()}
              />
            </div>
            <div className="sm:w-36">
              <label className="text-xs text-foreground-3 mb-1.5 block">Max products</label>
              <select
                className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-border-light"
                value={maxProducts}
                onChange={(e) => setMaxProducts(Number(e.target.value))}
              >
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={250}>250</option>
                <option value={500}>500</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={handleScan} loading={scanning} disabled={!siteUrl.trim()}>
              <Search className="w-4 h-4" />
              {scanning ? 'Scanning...' : 'Scan Site'}
            </Button>
            {scanResult && (
              <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border ${badge?.class}`}>
                {SOURCE_LABELS[scanResult.storeType] || scanResult.storeType}
              </span>
            )}
          </div>

          {/* Scanning indicator */}
          {scanning && (
            <div className="flex items-center gap-3 p-3 bg-surface-2 border border-border rounded-xl">
              <Loader2 className="w-4 h-4 text-info animate-spin shrink-0" />
              <div>
                <p className="text-sm text-foreground">Scanning {siteUrl}...</p>
                <p className="text-xs text-foreground-3 mt-0.5">Detecting store type and extracting product links</p>
              </div>
            </div>
          )}

          {/* Error */}
          {scanError && (
            <div className="flex items-start gap-2 p-3 bg-error/5 border border-error/20 rounded-xl">
              <AlertTriangle className="w-4 h-4 text-error shrink-0 mt-0.5" />
              <p className="text-sm text-error">{scanError}</p>
            </div>
          )}

          {/* Supported types info */}
          {!scanResult && !scanning && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {[
                { type: 'Shopify Stores', desc: 'Uses /products.json — full catalogue in seconds', icon: '🟢' },
                { type: 'WooCommerce', desc: 'Crawls shop/category pages with pagination', icon: '🟣' },
                { type: 'Any Website', desc: 'Heuristic link detection for product pages', icon: '⚪' },
              ].map((s) => (
                <div key={s.type} className="p-3 bg-surface-2 border border-border rounded-xl">
                  <p className="text-xs font-medium text-foreground mb-1">{s.icon} {s.type}</p>
                  <p className="text-[11px] text-foreground-3">{s.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* ── Results ── */}
      {scanResult && (
        <Card>
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">
                Found {scanResult.products.length} product{scanResult.products.length !== 1 ? 's' : ''}
              </p>
              <p className="text-xs text-foreground-3 mt-0.5">
                {selected.size > 0 ? `${selected.size} selected` : 'Select products to import'}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground-3" />
                <input
                  className="pl-8 pr-3 py-2 bg-surface-2 border border-border rounded-lg text-xs text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light w-44"
                  placeholder="Filter products..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {/* Select all/none */}
              <Button variant="secondary" size="sm" onClick={selected.size === filteredProducts.length ? selectNone : selectAll}>
                {selected.size === filteredProducts.length ? 'Deselect All' : 'Select All'}
              </Button>

              {/* View toggle */}
              <div className="flex items-center bg-surface-2 border border-border rounded-lg p-0.5">
                <button
                  onClick={() => setViewMode('grid')}
                  className={cn('p-1.5 rounded transition-colors', viewMode === 'grid' ? 'bg-accent text-accent-fg' : 'text-foreground-3 hover:text-foreground')}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={cn('p-1.5 rounded transition-colors', viewMode === 'list' ? 'bg-accent text-accent-fg' : 'text-foreground-3 hover:text-foreground')}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Import button */}
              {selected.size > 0 && (
                <Button onClick={handleOpenImport}>
                  <ShoppingBag className="w-4 h-4" />
                  Import {selected.size}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>

          {/* Product grid/list */}
          {filteredProducts.length === 0 ? (
            <div className="text-center py-12 text-foreground-3 text-sm">No products match your filter</div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((p) => (
                <ProductCard key={p.url} product={p} selected={selected.has(p.url)} onToggle={() => toggleProduct(p.url)} />
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              {filteredProducts.map((p) => (
                <ProductRow key={p.url} product={p} selected={selected.has(p.url)} onToggle={() => toggleProduct(p.url)} />
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Import done banner */}
      {importDone !== null && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50">
          <div className="flex items-center gap-3 px-5 py-3 bg-surface border border-border rounded-2xl shadow-2xl">
            <CheckCircle2 className="w-5 h-5 text-success shrink-0" />
            <p className="text-sm font-medium text-foreground">
              {importDone} product{importDone !== 1 ? 's' : ''} queued for import
            </p>
            <button
              onClick={() => setImportDone(null)}
              className="ml-2 text-foreground-3 hover:text-foreground text-xs underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ── Store selection modal ── */}
      <Modal open={importModal} onClose={() => setImportModal(false)} title="Import to Store" size="sm">
        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs text-foreground-3 mb-1.5 block">Target Shopify store</label>
            <select
              className="w-full bg-surface-2 border border-border rounded-xl px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-border-light"
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
            >
              <option value="">Select a store…</option>
              {(stores || []).map((s) => (
                <option key={s.id} value={s.id}>{s.name} — {s.url}</option>
              ))}
            </select>
          </div>

          <div className="p-3 bg-surface-2 border border-border rounded-xl">
            <p className="text-xs text-foreground-2 font-medium mb-1">
              {selected.size} product{selected.size !== 1 ? 's' : ''} will be queued
            </p>
            <p className="text-xs text-foreground-3">
              Each product URL will be imported individually using your current Settings. Check the Import page for live progress.
            </p>
          </div>

          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setImportModal(false)} className="flex-1">Cancel</Button>
            <Button onClick={handleImport} loading={importing} disabled={!storeId} className="flex-1">
              <ShoppingBag className="w-4 h-4" />
              Queue {selected.size} Imports
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
  );
}
