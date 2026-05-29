import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import { Store, Download, XCircle, TrendingUp } from 'lucide-react';
import { Page, PageHeader } from '../components/Layout';
import { Card, StatCard, CardHeader, CardTitle } from '../components/ui/Card';
import { Skeleton, SkeletonText } from '../components/ui/Skeleton';
import { getSummary } from '../lib/api';
import { formatDate, formatDuration, getStatusBg, getSourceBadge } from '../lib/utils';

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div
        style={{
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          borderRadius: 8,
          padding: '8px 12px',
          fontSize: 12,
          boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          pointerEvents: 'none',
        }}
      >
        <p style={{ color: 'var(--fg-2)', marginBottom: 6, fontWeight: 500 }}>{label}</p>
        {payload.map((p) => (
          <p key={p.name} style={{ color: p.color, margin: '2px 0' }}>{p.name}: <strong>{p.value}</strong></p>
        ))}
      </div>
    );
  }
  return null;
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSummary()
      .then(setData)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const pieData = data ? [
    { name: 'Success', value: data.successCount || 0, color: '#22c55e' },
    { name: 'Failed',  value: data.failedCount  || 0, color: '#ef4444' },
    { name: 'Running', value: data.runningCount || 0, color: '#3b82f6' },
  ].filter((d) => d.value > 0) : [];

  const chartGrid = 'var(--chart-grid)';
  const chartTick = 'var(--chart-tick)';
  const chartLegend = 'var(--chart-legend)';

  if (loading) {
    return (
      <Page>
        <PageHeader
          title="Dashboard"
          subtitle="Overview of all imports and store activity"
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-7 rounded-lg" />
              </div>
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-28" />
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
          <Card className="lg:col-span-2 space-y-3">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-[220px] w-full rounded-xl" />
          </Card>
          <Card className="space-y-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-[220px] w-full rounded-xl" />
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="space-y-3">
            <Skeleton className="h-4 w-28" />
            <SkeletonText lines={4} />
          </Card>
          <Card className="lg:col-span-2 space-y-3">
            <Skeleton className="h-4 w-32" />
            <SkeletonText lines={5} />
          </Card>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title="Dashboard"
        subtitle="Overview of all imports and store activity"
      />

      <>
          {/* Stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
            <StatCard
              title="Connected Stores"
              value={data?.totalStores}
              icon={Store}
              subtitle="Active integrations"
            />
            <StatCard
              title="Total Imports"
              value={data?.totalImports}
              icon={Download}
              subtitle="All time"
            />
            <StatCard
              title="Success Rate"
              value={`${data?.successRate ?? 0}%`}
              icon={TrendingUp}
              subtitle={`${data?.successCount ?? 0} successful`}
            />
            <StatCard
              title="Failed"
              value={data?.failedCount}
              icon={XCircle}
              subtitle="Needs attention"
            />
          </div>

          {/* Charts row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4 mb-6">
            {/* Daily bar chart */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Imports — Last 30 Days</CardTitle>
              </CardHeader>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data?.dailyStats || []} barSize={8} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: chartTick, fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => v?.slice(5) ?? v}
                  />
                  <YAxis tick={{ fill: chartTick, fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    content={<CustomTooltip />}
                    cursor={{ fill: 'var(--surface-3)', opacity: 0.5 }}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  <Bar dataKey="success" name="Success" fill="#22c55e" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="failed" name="Failed" fill="#ef4444" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Pie chart */}
            <Card>
              <CardHeader>
                <CardTitle>Status Breakdown</CardTitle>
              </CardHeader>
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="45%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Legend
                      iconType="circle"
                      iconSize={6}
                      formatter={(v) => <span style={{ color: chartLegend, fontSize: 11 }}>{v}</span>}
                    />
                    <Tooltip content={<CustomTooltip />} wrapperStyle={{ outline: 'none' }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-[220px] text-foreground-3 text-sm">No data yet</div>
              )}
            </Card>
          </div>

          {/* Source stats + Recent activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4">
            {/* Source breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>By Source Type</CardTitle>
              </CardHeader>
              <div className="space-y-3">
                {(data?.sourceStats || []).length === 0 && (
                  <p className="text-xs text-foreground-3">No imports yet</p>
                )}
                {(data?.sourceStats || []).map((s) => {
                  const badge = getSourceBadge(s.source_type);
                  const rate = s.total > 0 ? Math.round((s.success / s.total) * 100) : 0;
                  return (
                    <div key={s.source_type} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${badge.class}`}>
                          {badge.label}
                        </span>
                        <span className="text-xs text-foreground-3">{s.total} imports</span>
                      </div>
                      <span className={`text-xs font-medium ${rate >= 80 ? 'text-success' : rate >= 50 ? 'text-warning' : 'text-error'}`}>
                        {rate}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Recent activity */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
              </CardHeader>
              <div className="space-y-2">
                {(data?.recentActivity || []).length === 0 && (
                  <p className="text-xs text-foreground-3">No recent activity</p>
                )}
                {(data?.recentActivity || []).map((job) => (
                  <div key={job.id} className="flex items-start justify-between py-2 border-b border-border last:border-0 gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border shrink-0 mt-0.5 ${getStatusBg(job.status)}`}>
                        {job.status}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs text-foreground truncate">
                          {job.product_name || job.source_url}
                        </p>
                        <p className="text-xs text-foreground-3">{job.store_name}</p>
                      </div>
                    </div>
                    <span className="text-xs text-foreground-3 shrink-0 hidden sm:block">{formatDate(job.created_at)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
      </>
    </Page>
  );
}
