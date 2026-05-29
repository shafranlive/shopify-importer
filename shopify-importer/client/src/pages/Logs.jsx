import { useEffect, useState, useCallback, useRef } from 'react';
import {
  AlertCircle, AlertTriangle, Info, Search, Trash2,
  Download, RefreshCw, FileJson, FileText, ChevronDown, ChevronRight,
  ScrollText
} from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { cn, formatDate } from '../lib/utils';
import { getLogs, clearLogs } from '../lib/api';

const LEVEL_META = {
  error: {
    icon: AlertCircle,
    label: 'Error',
    row: 'border-l-2 border-l-error bg-error/5',
    badge: 'bg-error/10 text-error border-error/30',
    icon_color: 'text-error',
  },
  warn: {
    icon: AlertTriangle,
    label: 'Warning',
    row: 'border-l-2 border-l-warning bg-warning/5',
    badge: 'bg-warning/10 text-warning border-warning/30',
    icon_color: 'text-warning',
  },
  info: {
    icon: Info,
    label: 'Info',
    row: 'border-l-2 border-l-info/40',
    badge: 'bg-info/10 text-info border-info/30',
    icon_color: 'text-info',
  },
};

function LogRow({ log }) {
  const [expanded, setExpanded] = useState(false);
  const meta = LEVEL_META[log.level] || LEVEL_META.info;
  const Icon = meta.icon;

  return (
    <div className={cn('rounded-lg mb-1.5 overflow-hidden transition-all', meta.row)}>
      <div
        className="flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-surface-2/40 select-none"
        onClick={() => setExpanded((e) => !e)}
      >
        {/* Level icon */}
        <Icon className={cn('w-4 h-4 mt-0.5 shrink-0', meta.icon_color)} />

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className={cn('inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold border uppercase tracking-wide', meta.badge)}>
              {meta.label}
            </span>
            {log.context && (
              <span className="text-xs font-mono text-foreground-3 bg-surface-3 px-1.5 py-0.5 rounded">
                {log.context}
              </span>
            )}
            {log.store_name && (
              <span className="text-xs text-foreground-2 bg-surface-2 px-2 py-0.5 rounded border border-border">
                {log.store_name}
              </span>
            )}
          </div>
          <p className="text-sm text-foreground font-mono leading-snug break-words">{log.message}</p>
          {log.source_url && (
            <p className="text-xs text-foreground-3 font-mono mt-0.5 truncate">{log.source_url}</p>
          )}
        </div>

        {/* Timestamp + expand */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-foreground-3 whitespace-nowrap font-mono hidden sm:block">
            {formatDate(log.created_at)}
          </span>
          {log.detail ? (
            expanded
              ? <ChevronDown className="w-3.5 h-3.5 text-foreground-3" />
              : <ChevronRight className="w-3.5 h-3.5 text-foreground-3" />
          ) : (
            <span className="w-3.5" />
          )}
        </div>
      </div>

      {/* Detail / stack trace */}
      {expanded && log.detail && (
        <div className="px-4 pb-3">
          <pre className="text-xs text-foreground-3 font-mono bg-surface-3 border border-border rounded-lg p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed">
            {log.detail}
          </pre>
          {log.job_id && (
            <p className="text-xs text-foreground-3 mt-2 font-mono">
              Job ID: <span className="text-foreground-2">{log.job_id}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function Logs() {
  const [logs, setLogs]       = useState([]);
  const [stats, setStats]     = useState(null);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh]   = useState(false);
  const [search, setSearch]   = useState('');
  const [level, setLevel]     = useState('all');
  const [clearing, setClearing] = useState(false);
  const timerRef = useRef(null);

  const load = useCallback(() => {
    const params = {};
    if (search)           params.search = search;
    if (level !== 'all')  params.level  = level;
    params.limit = 500;

    getLogs(params).then((data) => {
      setLogs(data.logs);
      setStats(data.stats);
      setTotal(data.total);
    }).finally(() => setLoading(false));
  }, [search, level]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh
  useEffect(() => {
    if (autoRefresh) {
      timerRef.current = setInterval(load, 5000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [autoRefresh, load]);

  const handleClear = async () => {
    if (!confirm('Clear ALL system logs? This cannot be undone.')) return;
    setClearing(true);
    await clearLogs();
    load();
    setClearing(false);
  };

  const downloadUrl = (type) => {
    const params = new URLSearchParams();
    if (level !== 'all') params.set('level', level);
    const qs = params.toString();
    return type === 'json'
      ? `/api/logs/download-json${qs ? `?${qs}` : ''}`
      : `/api/logs/download${qs ? `?${qs}` : ''}`;
  };

  const statItems = [
    { label: 'Total',    value: stats?.total    ?? 0, color: 'text-foreground' },
    { label: 'Errors',   value: stats?.errors   ?? 0, color: 'text-error'    },
    { label: 'Warnings', value: stats?.warnings ?? 0, color: 'text-warning'  },
    { label: 'Info',     value: stats?.info     ?? 0, color: 'text-info'     },
  ];

  return (
    <Page>
      <PageHeader
        title="System Logs"
        subtitle="All import errors, warnings and events — downloadable for debugging"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <a href={downloadUrl('log')} download>
              <Button variant="secondary" size="sm">
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">.log</span>
              </Button>
            </a>
            <a href={downloadUrl('json')} download>
              <Button variant="secondary" size="sm">
                <FileJson className="w-3.5 h-3.5" />
                <span className="hidden xs:inline">.json</span>
              </Button>
            </a>
            <Button
              variant="danger"
              size="sm"
              onClick={handleClear}
              loading={clearing}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">Clear All</span>
            </Button>
          </div>
        }
      />

      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {statItems.map((s) => (
          <Card key={s.label} className="py-3 px-4 flex flex-col gap-1">
            <p className="text-xs text-foreground-3 uppercase tracking-wide">{s.label}</p>
            <p className={cn('text-2xl font-bold tabular-nums', s.color)}>{s.value}</p>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <Card className="mb-4 p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground-3" />
            <input
              className="w-full bg-surface-2 border border-border rounded-lg pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-foreground-3 focus:outline-none focus:border-border-light"
              placeholder="Search messages, URLs, contexts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Level filter + refresh row on mobile */}
          <div className="flex items-center gap-2">
            {/* Level filter */}
            <div className="flex items-center gap-0.5 bg-surface-2 border border-border rounded-lg p-1 flex-1 sm:flex-none overflow-x-auto">
              {['all', 'error', 'warn', 'info'].map((l) => (
                <button
                  key={l}
                  onClick={() => setLevel(l)}
                  className={cn(
                    'px-2.5 sm:px-3 py-1.5 text-xs rounded-md font-medium transition-all capitalize whitespace-nowrap',
                    level === l
                      ? l === 'error'  ? 'bg-error/20 text-error'
                      : l === 'warn'   ? 'bg-warning/20 text-warning'
                      : l === 'info'   ? 'bg-info/20 text-info'
                      : 'bg-accent text-accent-fg'
                      : 'text-foreground-3 hover:text-foreground'
                  )}
                >
                  {l === 'all' ? 'All' : l === 'warn' ? 'Warn' : l.charAt(0).toUpperCase() + l.slice(1)}
                </button>
              ))}
            </div>

            {/* Refresh */}
            <Button
              variant={autoRefresh ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setAutoRefresh((v) => !v)}
              className="shrink-0"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', autoRefresh && 'animate-spin')} />
              <span className="hidden sm:inline">{autoRefresh ? 'Live' : 'Auto Refresh'}</span>
            </Button>

            <Button variant="ghost" size="icon" onClick={load} className="shrink-0">
              <RefreshCw className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Log list */}
      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="p-4">
              <div className="flex items-start gap-3">
                <Skeleton className="h-4 w-4 rounded-full mt-0.5" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-56" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
                <Skeleton className="h-3 w-28" />
              </div>
            </Card>
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="text-center py-20">
          <ScrollText className="w-10 h-10 text-foreground-3 mx-auto mb-3" />
          <p className="text-sm font-medium text-foreground mb-1">No logs found</p>
          <p className="text-xs text-foreground-3">Errors and warnings from imports will appear here</p>
        </div>
      ) : (
        <div>
          <p className="text-xs text-foreground-3 mb-3">
            Showing {logs.length} of {total} entries
            {level !== 'all' && ` · filtered: ${level}`}
            {search && ` · search: "${search}"`}
          </p>
          <div>
            {logs.map((log) => (
              <LogRow key={log.id} log={log} />
            ))}
          </div>
        </div>
      )}

      {/* Download hint */}
      {logs.length > 0 && (
        <Card className="mt-6 bg-surface-2 border-border-light p-4">
          <p className="text-xs font-semibold text-foreground mb-1">Sharing logs for debugging</p>
          <p className="text-xs text-foreground-3">
            Download the <strong className="text-foreground-2">.log</strong> file for human-readable output or
            <strong className="text-foreground-2"> .json</strong> for full structured data including stack traces.
            The JSON file contains all metadata needed to diagnose import failures.
          </p>
          <div className="flex gap-2 mt-3">
            <a href={downloadUrl('log')} download>
              <Button variant="secondary" size="sm">
                <Download className="w-3.5 h-3.5" />
                Download .log
              </Button>
            </a>
            <a href={downloadUrl('json')} download>
              <Button variant="secondary" size="sm">
                <Download className="w-3.5 h-3.5" />
                Download .json
              </Button>
            </a>
          </div>
        </Card>
      )}
    </Page>
  );
}
