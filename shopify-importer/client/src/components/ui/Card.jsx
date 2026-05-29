import { cn } from '../../lib/utils';

export function Card({ children, className, ...props }) {
  return (
    <div className={cn('bg-surface border border-border rounded-xl p-5', className)} {...props}>
      {children}
    </div>
  );
}

export function CardHeader({ children, className }) {
  return <div className={cn('flex items-center justify-between mb-4', className)}>{children}</div>;
}

export function CardTitle({ children, className }) {
  return <h3 className={cn('text-sm font-semibold text-foreground', className)}>{children}</h3>;
}

export function StatCard({ title, value, subtitle, icon: Icon, trend, className }) {
  return (
    <Card className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium text-foreground-3 uppercase tracking-wide">{title}</p>
        {Icon && (
          <div className="p-1.5 bg-surface-2 rounded-lg border border-border">
            <Icon className="w-3.5 h-3.5 text-foreground-2" />
          </div>
        )}
      </div>
      <div>
        <p className="text-2xl font-bold text-foreground tabular-nums">{value ?? '—'}</p>
        {subtitle && <p className="text-xs text-foreground-3 mt-0.5">{subtitle}</p>}
      </div>
      {trend !== undefined && (
        <p className={cn('text-xs', trend >= 0 ? 'text-success' : 'text-error')}>
          {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% from last period
        </p>
      )}
    </Card>
  );
}
