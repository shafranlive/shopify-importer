import { useEffect, useState, useCallback } from 'react';
import {
  Monitor, Smartphone, Tablet, Globe, MapPin, Cpu,
  Chrome, RefreshCw, Search, ChevronLeft, ChevronRight,
  Activity, Users, TrendingUp, Clock, Eye, Layers
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { Table, Thead, Tbody, Th, Tr, Td } from '../components/ui/Table';
import {
  getDeviceSummary, getDevices, getDeviceDetail,
  getDeviceCountries, getDeviceBrowsers, getDeviceOS, getDeviceTypes, getDeviceActivity
} from '../lib/api';
import { formatDate, cn } from '../lib/utils';

/* ── helpers ─────────────────────────────────────── */
const FLAG_API = (code) =>
  code ? `https://flagcdn.com/24x18/${code.toLowerCase()}.png` : null;

function DeviceIcon({ type, className }) {
  const cls = cn('w-4 h-4', className);
  if (type === 'Mobile') return <Smartphone className={cls} />;
  if (type === 'Tablet') return <Tablet className={cls} />;
  return <Monitor className={cls} />;
}

function StatCard({ icon: Icon, title, value, sub, loading }) {
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-foreground-3 uppercase tracking-wide">{title}</p>
        <div className="p-1.5 bg-surface-2 rounded-lg border border-border">
          <Icon className="w-3.5 h-3.5 text-foreground-2" />
        </div>
      </div>
      {loading ? (
        <Skeleton className="h-8 w-20" />
      ) : (
        <div>
          <p className="text-2xl font-bold text-foreground tabular-nums">{value ?? '—'}</p>
          {sub && <p className="text-xs text-foreground-3 mt-0.5">{sub}</p>}
        </div>
      )}
    </Card>
  );
}

/* ── bar breakdown ────────────────────────────────── */
function BreakdownBar({ data, keyField, valueField, colorClass = 'bg-accent', loading }) {
  if (loading) return <SkeletonText lines={4} />;
  if (!data?.length) return <p className="text-xs text-foreground-3">No data yet</p>;

  const max = Math.max(...data.map((d) => d[valueField]));
  return (
    <div className="space-y-2.5">
      {data.map((d) => {
        const pct = max > 0 ? Math.round((d[valueField] / max) * 100) : 0;
        return (
          <div key={d[keyField]}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-foreground-2">{d[keyField] || 'Unknown'}</span>
              <span className="text-xs text-foreground-3 tabular-nums">{d[valueField]}</span>
            </div>
            <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
              <div className={cn('h-full rounded-full transition-all', colorClass)} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── session detail modal ─────────────────────────── */
function SessionDetailModal({ sessionId }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (sessionId) getDeviceDetail(sessionId).then(setData);
  }, [sessionId]);

  if (!data) {
    return (
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  const { session: s, jobs } = data;

  const fields = [
    { label: 'IP Address',    value: s.ip,          mono: true },
    { label: 'Device Type',   value: s.device_type  },
    { label: 'Browser',       value: s.browser ? `${s.browser} ${s.browser_version}` : '—' },
    { label: 'OS',            value: s.os ? `${s.os} ${s.os_version}` : '—' },
    { label: 'Country',       value: s.country      },
    { label: 'City / Region', value: [s.city, s.region].filter(Boolean).join(', ') || '—' },
    { label: 'ISP',           value: s.isp || '—'  },
    { label: 'Timezone',      value: s.timezone || '—' },
    { label: 'Total Imports', value: s.import_count },
    { label: 'First Seen',    value: formatDate(s.first_seen) },
    { label: 'Last Seen',     value: formatDate(s.last_seen) },
    { label: 'Coordinates',   value: s.lat && s.lng ? `${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}` : '—', mono: true },
  ];

  return (
    <div className="p-6 space-y-5">
      {/* Header identity */}
      <div className="flex items-center gap-3 p-4 bg-surface-2 rounded-xl border border-border">
        <div className="w-10 h-10 rounded-xl bg-surface-3 border border-border flex items-center justify-center shrink-0">
          <DeviceIcon type={s.device_type} className="text-foreground-2" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-foreground font-mono">{s.ip}</p>
            {s.country_code && (
              <img
                src={FLAG_API(s.country_code)}
                alt={s.country}
                className="h-3.5 rounded-sm"
                onError={(e) => { e.target.style.display = 'none'; }}
              />
            )}
            <span className="text-xs text-foreground-3">{s.country}</span>
          </div>
          <p className="text-xs text-foreground-3 mt-0.5">
            {s.browser} · {s.os} · {s.device_type}
          </p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-xl font-bold tabular-nums text-foreground">{s.import_count}</p>
          <p className="text-xs text-foreground-3">imports</p>
        </div>
      </div>

      {/* Field grid */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-3">
        {fields.map((f) => (
          <div key={f.label}>
            <p className="text-xs text-foreground-3 mb-0.5">{f.label}</p>
            <p className={cn('text-sm text-foreground', f.mono && 'font-mono')}>{f.value ?? '—'}</p>
          </div>
        ))}
      </div>

      {/* Recent jobs */}
      {jobs?.length > 0 && (
        <div>
          <p className="text-xs text-foreground-3 uppercase tracking-wide mb-2">Recent Imports from this Device</p>
          <div className="border border-border rounded-xl overflow-hidden divide-y divide-border">
            {jobs.slice(0, 8).map((j) => (
              <div key={j.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                <span className={cn(
                  'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border shrink-0',
                  j.status === 'success' ? 'bg-success/10 text-success border-success/20' :
                  j.status === 'failed'  ? 'bg-error/10 text-error border-error/20' :
                  'bg-surface-3 text-foreground-3 border-border'
                )}>
                  {j.status}
                </span>
                <span className="text-foreground truncate flex-1">{j.product_name || j.source_url}</span>
                <span className="text-foreground-3 shrink-0">{formatDate(j.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── main page ────────────────────────────────────── */
export default function Devices() {
  const [summary, setSummary]     = useState(null);
  const [devices, setDevices]     = useState([]);
  const [total, setTotal]         = useState(0);
  const [countries, setCountries] = useState([]);
  const [browsers, setBrowsers]   = useState([]);
  const [osData, setOsData]       = useState([]);
  const [dtypes, setDtypes]       = useState([]);
  const [activity, setActivity]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [search, setSearch]       = useState('');
  const [filterType, setFilterType] = useState('');
  const [page, setPage]           = useState(0);
  const [viewId, setViewId]       = useState(null);
  const LIMIT = 15;

  const loadAll = useCallback(() => {
    setLoading(true);
    Promise.all([
      getDeviceSummary(),
      getDevices({ search: search || undefined, device_type: filterType || undefined, limit: LIMIT, offset: page * LIMIT }),
      getDeviceCountries(),
      getDeviceBrowsers(),
      getDeviceOS(),
      getDeviceTypes(),
      getDeviceActivity(),
    ]).then(([sum, devs, ctrs, brws, os, dt, act]) => {
      setSummary(sum);
      setDevices(devs.sessions);
      setTotal(devs.total);
      setCountries(ctrs);
      setBrowsers(brws);
      setOsData(os);
      setDtypes(dt);
      setActivity(act);
    }).catch(console.error)
      .finally(() => setLoading(false));
  }, [search, filterType, page]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const totalPages = Math.ceil(total / LIMIT);

  return (
    <Page>
      <PageHeader
        title="Device Tracker"
        subtitle="Every IP, device, and location that has used this importer"
        actions={
          <Button variant="secondary" size="sm" onClick={loadAll}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
        }
      />

      {/* Summary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <StatCard icon={Users}      title="Unique Devices"   value={summary?.totalDevices}   sub="distinct IPs" loading={loading && !summary} />
        <StatCard icon={Globe}      title="Countries"        value={summary?.totalCountries} sub="geographic spread" loading={loading && !summary} />
        <StatCard icon={TrendingUp} title="Imports Tracked"  value={summary?.totalImports}   sub="with device data" loading={loading && !summary} />
        <StatCard icon={Activity}   title="Active Today"     value={summary?.activeToday}    sub="devices seen today" loading={loading && !summary} />
      </div>

      {/* Breakdowns row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {/* Countries */}
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>By Country</CardTitle></CardHeader>
          {loading && !countries.length ? (
            <SkeletonText lines={5} />
          ) : countries.length === 0 ? (
            <p className="text-xs text-foreground-3">No data yet</p>
          ) : (
            <div className="space-y-2">
              {countries.slice(0, 8).map((c) => (
                <div key={c.country_code} className="flex items-center gap-2.5">
                  {c.country_code ? (
                    <img
                      src={FLAG_API(c.country_code)}
                      alt={c.country}
                      className="h-3.5 w-6 rounded-sm object-cover shrink-0"
                      onError={(e) => { e.target.replaceWith(Object.assign(document.createElement('span'), { className: 'w-6 h-3.5 bg-surface-3 rounded-sm shrink-0 inline-block' })); }}
                    />
                  ) : (
                    <span className="w-6 h-3.5 bg-surface-3 rounded-sm shrink-0 inline-block" />
                  )}
                  <span className="text-xs text-foreground-2 flex-1 truncate">{c.country || 'Unknown'}</span>
                  <span className="text-xs text-foreground-3 tabular-nums">{c.device_count} device{c.device_count !== 1 ? 's' : ''}</span>
                  <span className="text-xs font-medium text-foreground tabular-nums">{c.total_imports} imports</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Browser */}
        <Card>
          <CardHeader><CardTitle>Browsers</CardTitle></CardHeader>
          <BreakdownBar data={browsers} keyField="browser" valueField="count" loading={loading && !browsers.length} />
        </Card>

        {/* OS */}
        <Card>
          <CardHeader><CardTitle>Operating Systems</CardTitle></CardHeader>
          <BreakdownBar data={osData} keyField="os" valueField="count" loading={loading && !osData.length} />
        </Card>
      </div>

      {/* Device type pills + activity */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <Card>
          <CardHeader><CardTitle>Device Types</CardTitle></CardHeader>
          {loading && !dtypes.length ? (
            <SkeletonText lines={3} />
          ) : (
            <div className="space-y-3">
              {dtypes.map((d) => (
                <div key={d.device_type} className="flex items-center gap-2.5">
                  <DeviceIcon type={d.device_type} className="text-foreground-3 shrink-0" />
                  <span className="text-xs text-foreground-2 flex-1">{d.device_type}</span>
                  <span className="text-xs font-bold text-foreground tabular-nums">{d.count}</span>
                </div>
              ))}
              {dtypes.length === 0 && <p className="text-xs text-foreground-3">No data yet</p>}
            </div>
          )}
        </Card>

        {/* Recent activity */}
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Recent Activity by Device</CardTitle></CardHeader>
          {loading && !activity.length ? (
            <SkeletonText lines={5} />
          ) : activity.length === 0 ? (
            <p className="text-xs text-foreground-3">No activity yet</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {activity.slice(0, 12).map((a, i) => (
                <div key={i} className="flex items-center gap-2.5 text-xs py-1.5 border-b border-border last:border-0">
                  <DeviceIcon type={a.device_type} className="text-foreground-3 shrink-0" />
                  <span className="font-mono text-foreground-2 shrink-0">{a.ip}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {a.country && (
                      <span className="text-foreground-3 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {[a.city, a.country].filter(Boolean).join(', ')}
                      </span>
                    )}
                  </div>
                  <span className="text-foreground-3 flex-1 truncate">{a.browser} · {a.os}</span>
                  <span className="text-foreground font-medium tabular-nums shrink-0">{a.imports} imports</span>
                  <span className="text-foreground-3 shrink-0">{a.date}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Full device sessions */}
      <Card className="p-0 overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 px-4 py-3 border-b border-border">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground-3" />
            <input
              className="w-full bg-surface-2 border border-border rounded-lg pl-9 pr-3 py-1.5 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="Search IP, browser, country..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              className="bg-surface-2 border border-border rounded-lg px-3 py-1.5 text-sm text-foreground focus:outline-none flex-1 sm:flex-none"
              value={filterType}
              onChange={(e) => { setFilterType(e.target.value); setPage(0); }}
            >
              <option value="">All Devices</option>
              <option value="Desktop">Desktop</option>
              <option value="Mobile">Mobile</option>
              <option value="Tablet">Tablet</option>
            </select>
            <p className="text-xs text-foreground-3 shrink-0">{total} total</p>
          </div>
        </div>

        {/* Mobile card list */}
        <div className="sm:hidden">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="p-4 border-b border-border space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-48" />
                <div className="flex gap-2">
                  <Skeleton className="h-5 w-16 rounded" />
                  <Skeleton className="h-5 w-16 rounded" />
                </div>
              </div>
            ))
          ) : devices.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-2">
              <Monitor className="w-8 h-8 text-foreground-3" />
              <p className="text-sm text-foreground-3">No devices tracked yet</p>
            </div>
          ) : devices.map((d) => (
            <div
              key={d.id}
              className="p-4 border-b border-border last:border-0 cursor-pointer active:bg-surface-2/50"
              onClick={() => setViewId(d.id)}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <DeviceIcon type={d.device_type} className="text-foreground-3 shrink-0" />
                  <span className="font-mono text-sm text-foreground truncate">{d.ip}</span>
                </div>
                <span className="text-lg font-bold tabular-nums text-foreground shrink-0">{d.import_count}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap text-xs text-foreground-3">
                {d.country_code && (
                  <img src={FLAG_API(d.country_code)} alt={d.country} className="h-3 rounded-sm" onError={(e) => { e.target.style.display = 'none'; }} />
                )}
                <span>{[d.city, d.country].filter(Boolean).join(', ') || '—'}</span>
                <span>·</span>
                <span>{d.browser}</span>
                <span>·</span>
                <span>{d.os}</span>
              </div>
              <p className="text-xs text-foreground-3 mt-1">Last seen: {formatDate(d.last_seen)}</p>
            </div>
          ))}
        </div>

        {/* Desktop table */}
        <div className="hidden sm:block">
          <Table>
            <Thead>
              <Th>IP Address</Th>
              <Th>Device</Th>
              <Th>Browser</Th>
              <Th>OS</Th>
              <Th>Location</Th>
              <Th>ISP</Th>
              <Th>Imports</Th>
              <Th>First Seen</Th>
              <Th>Last Seen</Th>
              <Th></Th>
            </Thead>
            <Tbody>
              {loading ? (
                Array.from({ length: 8 }).map((_, row) => (
                  <tr key={row}>
                    {Array.from({ length: 10 }).map((__, col) => (
                      <td key={col} className="px-4 py-3">
                        <Skeleton className="h-3 w-full max-w-[100px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : devices.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <Monitor className="w-8 h-8 text-foreground-3" />
                      <p className="text-sm text-foreground-3">No devices tracked yet</p>
                      <p className="text-xs text-foreground-3">Device data is captured automatically when an import is triggered</p>
                    </div>
                  </td>
                </tr>
              ) : devices.map((d) => (
                <Tr key={d.id} onClick={() => setViewId(d.id)}>
                  <Td><span className="font-mono text-xs text-foreground">{d.ip}</span></Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <DeviceIcon type={d.device_type} className="text-foreground-3 shrink-0" />
                      <span className="text-xs">{d.device_type}</span>
                    </div>
                  </Td>
                  <Td><span className="text-xs">{d.browser}{d.browser_version ? ` ${d.browser_version}` : ''}</span></Td>
                  <Td><span className="text-xs">{d.os}{d.os_version ? ` ${d.os_version}` : ''}</span></Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      {d.country_code && (
                        <img src={FLAG_API(d.country_code)} alt={d.country} className="h-3 rounded-sm shrink-0" onError={(e) => { e.target.style.display = 'none'; }} />
                      )}
                      <span className="text-xs truncate max-w-[120px]">
                        {[d.city, d.country].filter(Boolean).join(', ') || '—'}
                      </span>
                    </div>
                  </Td>
                  <Td><span className="text-xs text-foreground-3 truncate max-w-[120px] block">{d.isp || '—'}</span></Td>
                  <Td><span className="font-bold text-sm tabular-nums text-foreground">{d.import_count}</span></Td>
                  <Td><span className="text-xs">{formatDate(d.first_seen)}</span></Td>
                  <Td><span className="text-xs">{formatDate(d.last_seen)}</span></Td>
                  <Td>
                    <Button size="icon" variant="ghost" onClick={(e) => { e.stopPropagation(); setViewId(d.id); }} title="View detail">
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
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

      {/* Detail modal */}
      <Modal open={!!viewId} onClose={() => setViewId(null)} title="Device Session Detail" size="lg">
        <SessionDetailModal sessionId={viewId} />
      </Modal>
    </Page>
  );
}
