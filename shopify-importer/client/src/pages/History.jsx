import { useEffect, useState, useCallback } from 'react';
import {
  Search, RotateCcw, Trash2, ExternalLink,
  ChevronLeft, ChevronRight, Download, Eye, Filter
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Table, Thead, Tbody, Th, Tr, Td } from '../components/ui/Table';
import { Skeleton } from '../components/ui/Skeleton';
import { getImports, getImport, retryImport, deleteImport, getStores, getExportUrl } from '../lib/api';
import { formatDate, formatDuration, getStatusBg, getSourceBadge, truncateUrl, cn } from '../lib/utils';

const STEP_STATUS = {
  success: 'text-success',
  error: 'text-error',
  warning: 'text-warning',
  running: 'text-info',
};

function JobDetailModal({ jobId }) {
  const [job, setJob] = useState(null);

  useEffect(() => {
    if (jobId) getImport(jobId).then(setJob);
  }, [jobId]);

  if (!job) {
    return (
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="grid grid-cols-2 gap-4 text-sm">
        {[
          { label: 'Product', value: job.product_name || '—' },
          { label: 'Store', value: job.store_name },
          { label: 'Variants', value: job.variant_count || 0 },
          { label: 'Images', value: job.image_count || 0 },
          { label: 'Duration', value: formatDuration(job.duration_ms) },
          { label: 'Completed', value: formatDate(job.completed_at) },
        ].map((f) => (
          <div key={f.label}>
            <p className="text-xs text-foreground-3 mb-1">{f.label}</p>
            <p className="text-foreground font-medium text-sm">{f.value}</p>
          </div>
        ))}
        <div>
          <p className="text-xs text-foreground-3 mb-1">Status</p>
          <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', getStatusBg(job.status))}>
            {job.status}
          </span>
        </div>
        {job.source_type && (
          <div>
            <p className="text-xs text-foreground-3 mb-1">Source Type</p>
            <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', getSourceBadge(job.source_type).class)}>
              {getSourceBadge(job.source_type).label}
            </span>
          </div>
        )}
      </div>

      <div>
        <p className="text-xs text-foreground-3 mb-1">Source URL</p>
        <a href={job.source_url} target="_blank" rel="noreferrer" className="text-xs text-foreground-2 hover:text-foreground font-mono break-all flex items-start gap-1">
          <span>{job.source_url}</span>
          <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
        </a>
      </div>

      {job.shopify_product_url && (
        <div>
          <p className="text-xs text-foreground-3 mb-1">Shopify Product</p>
          <a href={job.shopify_product_url} target="_blank" rel="noreferrer" className="text-xs text-foreground-2 hover:text-foreground flex items-center gap-1">
            View in Shopify Admin <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}

      {job.error_message && (
        <div className="p-3 bg-error/10 border border-error/20 rounded-lg text-xs text-error">
          <p className="font-medium mb-1">Error</p>
          {job.error_message}
        </div>
      )}

      {job.step_log?.length > 0 && (
        <div>
          <p className="text-xs text-foreground-3 mb-2 uppercase tracking-wide">Import Log</p>
          <div className="bg-surface-2 border border-border rounded-lg p-4 space-y-1.5 max-h-64 overflow-y-auto font-mono">
            {job.step_log.map((step, i) => (
              <div key={i} className="flex items-start gap-2 text-xs">
                <span className={cn('shrink-0', STEP_STATUS[step.status] || 'text-foreground-3')}>
                  {step.status === 'success' ? '✓' : step.status === 'error' ? '✗' : step.status === 'warning' ? '⚠' : '→'}
                </span>
                <span className={cn('flex-1', STEP_STATUS[step.status] || 'text-foreground-2')}>{step.message}</span>
                <span className="shrink-0 text-foreground-3 hidden sm:block">{new Date(step.ts).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* Mobile card row */
function MobileJobCard({ job, onView, onRetry, onDelete }) {
  const badge = getSourceBadge(job.source_type);
  return (
    <div
      className="p-4 border-b border-border last:border-0 cursor-pointer active:bg-surface-2/50"
      onClick={() => onView(job.id)}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground truncate">{job.product_name || '—'}</p>
          <p className="text-xs text-foreground-3 font-mono truncate mt-0.5">{truncateUrl(job.source_url, 40)}</p>
        </div>
        <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border shrink-0', getStatusBg(job.status))}>
          {job.status}
        </span>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {job.source_type && (
          <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', badge.class)}>
            {badge.label}
          </span>
        )}
        <span className="text-xs text-foreground-3">{job.store_name}</span>
        <span className="text-xs text-foreground-3 ml-auto">{formatDate(job.created_at)}</span>
      </div>
      <div className="flex items-center gap-1 mt-2" onClick={(e) => e.stopPropagation()}>
        <Button size="sm" variant="ghost" onClick={() => onView(job.id)}>
          <Eye className="w-3.5 h-3.5" /> View
        </Button>
        {job.status === 'failed' && (
          <Button size="sm" variant="ghost" onClick={() => onRetry(job.id)}>
            <RotateCcw className="w-3.5 h-3.5" /> Retry
          </Button>
        )}
        {job.shopify_product_url && (
          <a href={job.shopify_product_url} target="_blank" rel="noreferrer">
            <Button size="sm" variant="ghost">
              <ExternalLink className="w-3.5 h-3.5" /> Shopify
            </Button>
          </a>
        )}
        <Button size="icon" variant="ghost" className="ml-auto text-error/60 hover:text-error hover:bg-error/10" onClick={() => onDelete(job.id)}>
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>
    </div>
  );
}

export default function History() {
  const [jobs, setJobs] = useState([]);
  const [stores, setStores] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [viewJobId, setViewJobId] = useState(null);
  const [showFilters, setShowFilters] = useState(false);

  const [search, setSearch] = useState('');
  const [filterStore, setFilterStore] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterType, setFilterType] = useState('');
  const [page, setPage] = useState(0);
  const LIMIT = 20;

  const load = useCallback(() => {
    setLoading(true);
    getImports({
      search: search || undefined,
      store_id: filterStore || undefined,
      status: filterStatus || undefined,
      source_type: filterType || undefined,
      limit: LIMIT,
      offset: page * LIMIT,
    })
      .then((r) => { setJobs(r.jobs); setTotal(r.total); })
      .finally(() => setLoading(false));
  }, [search, filterStore, filterStatus, filterType, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { getStores().then(setStores); }, []);

  const handleRetry = async (id) => { await retryImport(id); load(); };
  const handleDelete = async (id) => {
    if (!confirm('Delete this import record?')) return;
    await deleteImport(id);
    load();
  };

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <Page>
      <PageHeader
        title="Import History"
        subtitle={`${total} total imports`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" className="sm:hidden" onClick={() => setShowFilters(!showFilters)}>
              <Filter className="w-3.5 h-3.5" />
            </Button>
            <a href={getExportUrl({ store_id: filterStore, status: filterStatus })} download>
              <Button variant="secondary" size="sm">
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export CSV</span>
              </Button>
            </a>
          </div>
        }
      />

      {/* Filters — always visible on sm+, toggled on mobile */}
      <Card className={cn('mb-4 p-3 sm:p-4', !showFilters && 'hidden sm:block')}>
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground-3" />
            <input
              className="w-full bg-surface-2 border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="Search by URL or product name..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {[
              { value: filterStore, onChange: (v) => { setFilterStore(v); setPage(0); }, options: [['', 'All Stores'], ...stores.map((s) => [s.id, s.name])] },
              { value: filterStatus, onChange: (v) => { setFilterStatus(v); setPage(0); }, options: [['', 'All Statuses'], ['success','Success'],['failed','Failed'],['running','Running'],['queued','Queued']] },
              { value: filterType, onChange: (v) => { setFilterType(v); setPage(0); }, options: [['', 'All Sources'], ['shopify','Shopify'],['woocommerce','WooCommerce'],['amazon','Amazon'],['generic','Generic']] },
            ].map((sel, i) => (
              <select
                key={i}
                className="bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none flex-1 min-w-[110px]"
                value={sel.value}
                onChange={(e) => sel.onChange(e.target.value)}
              >
                {sel.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            ))}
          </div>
        </div>
      </Card>

      {/* Desktop table / Mobile card list */}
      <Card className="p-0 overflow-hidden">
        {/* Desktop table (hidden on mobile) */}
        <div className="hidden sm:block">
          <Table>
            <Thead>
              <Th>Product</Th>
              <Th>Store</Th>
              <Th>Source</Th>
              <Th>Status</Th>
              <Th>Variants</Th>
              <Th>Images</Th>
              <Th>Duration</Th>
              <Th>Date</Th>
              <Th>Actions</Th>
            </Thead>
            <Tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, row) => (
                  <tr key={`sk-${row}`}>
                    {Array.from({ length: 9 }).map((__, col) => (
                      <td key={`sk-${row}-${col}`} className="px-4 py-3">
                        <Skeleton className="h-3 w-full max-w-[120px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : jobs.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-sm text-foreground-3">No imports found</td></tr>
              ) : jobs.map((job) => (
                <Tr key={job.id} onClick={() => setViewJobId(job.id)}>
                  <Td>
                    <div className="max-w-[180px]">
                      <p className="text-foreground text-xs font-medium truncate">{job.product_name || '—'}</p>
                      <p className="text-foreground-3 text-xs font-mono truncate">{truncateUrl(job.source_url, 35)}</p>
                    </div>
                  </Td>
                  <Td><span className="text-xs">{job.store_name}</span></Td>
                  <Td>
                    {job.source_type && (
                      <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', getSourceBadge(job.source_type).class)}>
                        {getSourceBadge(job.source_type).label}
                      </span>
                    )}
                  </Td>
                  <Td>
                    <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border', getStatusBg(job.status))}>
                      {job.status}
                    </span>
                  </Td>
                  <Td><span className="tabular-nums text-xs">{job.variant_count || 0}</span></Td>
                  <Td><span className="tabular-nums text-xs">{job.image_count || 0}</span></Td>
                  <Td><span className="text-xs">{formatDuration(job.duration_ms)}</span></Td>
                  <Td><span className="text-xs">{formatDate(job.created_at)}</span></Td>
                  <Td>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button size="icon" variant="ghost" onClick={() => setViewJobId(job.id)}><Eye className="w-3.5 h-3.5" /></Button>
                      {job.status === 'failed' && (
                        <Button size="icon" variant="ghost" onClick={() => handleRetry(job.id)}><RotateCcw className="w-3.5 h-3.5" /></Button>
                      )}
                      {job.shopify_product_url && (
                        <a href={job.shopify_product_url} target="_blank" rel="noreferrer">
                          <Button size="icon" variant="ghost"><ExternalLink className="w-3.5 h-3.5" /></Button>
                        </a>
                      )}
                      <Button size="icon" variant="ghost" className="text-error/60 hover:text-error hover:bg-error/10" onClick={() => handleDelete(job.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>

        {/* Mobile card list */}
        <div className="sm:hidden">
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="p-4 border-b border-border space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-full" />
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16 rounded" />
                  <Skeleton className="h-5 w-16 rounded" />
                </div>
              </div>
            ))
          ) : jobs.length === 0 ? (
            <div className="p-10 text-center text-sm text-foreground-3">No imports found</div>
          ) : jobs.map((job) => (
            <MobileJobCard
              key={job.id}
              job={job}
              onView={setViewJobId}
              onRetry={handleRetry}
              onDelete={handleDelete}
            />
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <p className="text-xs text-foreground-3">
              {page * LIMIT + 1}–{Math.min((page + 1) * LIMIT, total)} of {total}
            </p>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <span className="text-xs text-foreground-2 px-2">{page + 1}/{totalPages}</span>
              <Button size="icon" variant="ghost" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal open={!!viewJobId} onClose={() => setViewJobId(null)} title="Import Details" size="lg">
        <JobDetailModal jobId={viewJobId} />
      </Modal>
    </Page>
  );
}
