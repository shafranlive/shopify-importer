import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import {
  CheckCircle, XCircle, Download, RotateCcw
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { getStoreReports, getErrors, getTimeline, retryImport, getExportUrl } from '../lib/api';
import { formatDate, formatDuration, getSourceBadge, cn } from '../lib/utils';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="bg-surface-2 border border-border rounded-lg p-3 text-xs shadow-xl">
        <p className="text-foreground-2 mb-2 font-medium">{label}</p>
        {payload.map((p) => (
          <p key={p.name} style={{ color: p.color }} className="flex items-center gap-2">
            <span>{p.name}:</span><span className="font-semibold">{p.value}</span>
          </p>
        ))}
      </div>
    );
  }
  return null;
};

export default function Reports() {
  const [storeStats, setStoreStats] = useState([]);
  const [errors, setErrors] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [period, setPeriod] = useState('30d');
  const [activeTab, setActiveTab] = useState('stores');
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState({});

  useEffect(() => {
    setLoading(true);
    Promise.all([
      getStoreReports(),
      getErrors(),
      getTimeline(period),
    ]).then(([s, e, t]) => {
      setStoreStats(s);
      setErrors(e);
      setTimeline(t);
    }).finally(() => setLoading(false));
  }, [period]);

  const handleRetry = async (id) => {
    setRetrying((r) => ({ ...r, [id]: true }));
    try {
      await retryImport(id);
      const e = await getErrors();
      setErrors(e);
    } finally {
      setRetrying((r) => { const n = { ...r }; delete n[id]; return n; });
    }
  };

  const tabs = [
    { id: 'stores', label: 'Store Reports' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'errors', label: `Errors${errors ? ` (${errors.total})` : ''}` },
  ];

  const chartGrid = 'var(--chart-grid)';
  const chartTick = 'var(--chart-tick)';

  if (loading) {
    return (
      <Page>
        <PageHeader
          title="Reports"
          subtitle="Detailed analytics and import performance"
        />
        <div className="flex items-center gap-1 mb-5 bg-surface border border-border rounded-xl p-1 w-fit">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-28 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-16" />
            </Card>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, i) => (
            <Card key={i} className="space-y-3">
              <Skeleton className="h-4 w-40" />
              <SkeletonText lines={4} />
            </Card>
          ))}
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title="Reports"
        subtitle="Detailed analytics and import performance"
        actions={
          <a href={getExportUrl()} download>
            <Button variant="secondary" size="sm">
              <Download className="w-3.5 h-3.5" />
              Export All CSV
            </Button>
          </a>
        }
      />

      {/* Tab bar */}
      <div className="flex items-center gap-1 mb-5 bg-surface border border-border rounded-xl p-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'px-3 sm:px-4 py-2 text-sm rounded-lg transition-all whitespace-nowrap shrink-0',
              activeTab === tab.id
                ? 'bg-accent text-accent-fg font-medium'
                : 'text-foreground-3 hover:text-foreground'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <>
          {/* Store Reports Tab */}
          {activeTab === 'stores' && (
            <div className="space-y-5">
              {/* Summary cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Card>
                  <p className="text-xs text-foreground-3 uppercase tracking-wide mb-2">Total Stores</p>
                  <p className="text-2xl font-bold">{storeStats.length}</p>
                </Card>
                <Card>
                  <p className="text-xs text-foreground-3 uppercase tracking-wide mb-2">Total Imports</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {storeStats.reduce((a, s) => a + (s.total_imports || 0), 0)}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-foreground-3 uppercase tracking-wide mb-2">Total Success</p>
                  <p className="text-2xl font-bold tabular-nums text-success">
                    {storeStats.reduce((a, s) => a + (s.success_count || 0), 0)}
                  </p>
                </Card>
                <Card>
                  <p className="text-xs text-foreground-3 uppercase tracking-wide mb-2">Total Failed</p>
                  <p className="text-2xl font-bold tabular-nums text-error">
                    {storeStats.reduce((a, s) => a + (s.failed_count || 0), 0)}
                  </p>
                </Card>
              </div>

              {/* Per-store cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
                {storeStats.map((store) => {
                  const rate = store.total_imports > 0 ? Math.round((store.success_count / store.total_imports) * 100) : 0;
                  return (
                    <Card key={store.id}>
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <div className="flex items-center gap-2 mb-0.5">
                            <div className="w-2 h-2 rounded-full bg-success" />
                            <p className="text-sm font-semibold text-foreground">{store.name}</p>
                          </div>
                          <p className="text-xs text-foreground-3 font-mono">{store.url?.replace('https://', '')}</p>
                        </div>
                        <div className="text-right">
                          <p className={cn('text-xl font-bold', rate >= 80 ? 'text-success' : rate >= 50 ? 'text-warning' : 'text-error')}>
                            {rate}%
                          </p>
                          <p className="text-xs text-foreground-3">success rate</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mb-4">
                        {[
                          { label: 'Total', value: store.total_imports || 0, color: 'text-foreground' },
                          { label: 'Success', value: store.success_count || 0, color: 'text-success' },
                          { label: 'Failed', value: store.failed_count || 0, color: 'text-error' },
                          { label: 'Avg Time', value: formatDuration(store.avg_duration_ms), color: 'text-foreground-2' },
                        ].map((stat) => (
                          <div key={stat.label} className="bg-surface-2 rounded-lg p-2.5 text-center">
                            <p className={cn('text-lg font-bold tabular-nums', stat.color)}>{stat.value}</p>
                            <p className="text-xs text-foreground-3 mt-0.5">{stat.label}</p>
                          </div>
                        ))}
                      </div>

                      {/* Progress bar */}
                      <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full transition-all"
                          style={{ width: `${rate}%` }}
                        />
                      </div>

                      <p className="text-xs text-foreground-3 mt-2">
                        Last import: {formatDate(store.last_import_at)}
                      </p>
                    </Card>
                  );
                })}
              </div>

              {storeStats.length === 0 && (
                <div className="text-center py-16 text-foreground-3 text-sm">
                  No store data yet
                </div>
              )}
            </div>
          )}

          {/* Timeline Tab */}
          {activeTab === 'timeline' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <p className="text-sm text-foreground-2">Period:</p>
                {['24h', '30d'].map((p) => (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={cn(
                      'px-3 py-1.5 text-xs rounded-lg transition-all',
                      period === p ? 'bg-accent text-accent-fg font-medium' : 'bg-surface-2 text-foreground-2 hover:text-foreground border border-border'
                    )}
                  >
                    {p === '24h' ? 'Last 24 Hours' : 'Last 30 Days'}
                  </button>
                ))}
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Import Timeline — {period === '24h' ? 'Hourly' : 'Daily'}</CardTitle>
                </CardHeader>
                {timeline.length === 0 ? (
                  <div className="flex items-center justify-center h-64 text-foreground-3 text-sm">No data for this period</div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={timeline} barSize={period === '24h' ? 12 : 8}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                      <XAxis
                        dataKey="period"
                        tick={{ fill: chartTick, fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => period === '24h' ? v.slice(11, 16) : v.slice(5)}
                      />
                      <YAxis tick={{ fill: chartTick, fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip content={<CustomTooltip />} />
                      <Bar dataKey="success" name="Success" fill="#22c55e" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="failed" name="Failed" fill="#ef4444" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </Card>
            </div>
          )}

          {/* Errors Tab */}
          {activeTab === 'errors' && errors && (
            <div className="space-y-5">
              {/* Error groups summary */}
              {errors.errorGroups.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Common Error Patterns</CardTitle>
                  </CardHeader>
                  <div className="space-y-2">
                    {errors.errorGroups.slice(0, 8).map((g, i) => (
                      <div key={i} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                        <p className="text-xs text-foreground-2 flex-1 truncate pr-4 font-mono">{g.message.substring(0, 80)}</p>
                        <span className="text-xs bg-error/10 text-error border border-error/20 rounded px-2 py-0.5 shrink-0">
                          {g.count}×
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              {/* Failed imports list */}
              <Card className="p-0 overflow-hidden">
                <div className="px-5 py-4 border-b border-border">
                  <p className="text-sm font-semibold text-foreground">{errors.total} Failed Imports</p>
                </div>
                {errors.errors.length === 0 ? (
                  <div className="p-8 text-center">
                    <CheckCircle className="w-8 h-8 text-success mx-auto mb-2" />
                    <p className="text-sm text-foreground-3">No failed imports</p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {errors.errors.map((job) => (
                      <div key={job.id} className="px-4 sm:px-5 py-3 sm:py-4 flex items-start gap-3">
                        <XCircle className="w-4 h-4 text-error shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start gap-2 mb-1 flex-wrap">
                            <p className="text-sm text-foreground font-medium truncate flex-1">
                              {job.product_name || job.source_url}
                            </p>
                            {job.source_type && (
                              <span className={cn('inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border shrink-0', getSourceBadge(job.source_type).class)}>
                                {getSourceBadge(job.source_type).label}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-foreground-3 mb-1">{job.store_name} · {formatDate(job.created_at)}</p>
                          {job.error_message && (
                            <p className="text-xs text-error/80 font-mono truncate">{job.error_message}</p>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            loading={retrying[job.id]}
                            onClick={() => handleRetry(job.id)}
                            className="mt-2 sm:hidden"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Retry
                          </Button>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          loading={retrying[job.id]}
                          onClick={() => handleRetry(job.id)}
                          className="hidden sm:inline-flex shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Retry
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
      </>
    </Page>
  );
}
