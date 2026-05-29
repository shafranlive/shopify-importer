import { cn } from '../../lib/utils';

export function Badge({ children, className, variant = 'default' }) {
  const variants = {
    default: 'bg-surface-3 text-foreground-2 border-border',
    success: 'bg-success/10 text-success border-success/20',
    error: 'bg-error/10 text-error border-error/20',
    warning: 'bg-warning/10 text-warning border-warning/20',
    info: 'bg-info/10 text-info border-info/20',
  };

  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border',
      variants[variant] || variants.default,
      className
    )}>
      {children}
    </span>
  );
}
