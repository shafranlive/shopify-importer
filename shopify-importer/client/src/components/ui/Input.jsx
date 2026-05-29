import { cn } from '../../lib/utils';

export function Input({ className, label, error, ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-medium text-foreground-2 uppercase tracking-wide">{label}</label>}
      <input
        className={cn(
          'w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground',
          'placeholder:text-foreground-3 focus:outline-none focus:border-border-light focus:ring-1',
          'transition-colors duration-150',
          error && 'border-error/50 focus:border-error',
          className
        )}
        style={{ '--tw-ring-color': 'var(--focus-ring)' }}
        {...props}
      />
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

export function Textarea({ className, label, error, ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-medium text-foreground-2 uppercase tracking-wide">{label}</label>}
      <textarea
        className={cn(
          'w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground',
          'placeholder:text-foreground-3 focus:outline-none focus:border-border-light focus:ring-1',
          'transition-colors duration-150 resize-none',
          error && 'border-error/50 focus:border-error',
          className
        )}
        style={{ '--tw-ring-color': 'var(--focus-ring)' }}
        {...props}
      />
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

export function Select({ className, label, error, children, ...props }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && <label className="text-xs font-medium text-foreground-2 uppercase tracking-wide">{label}</label>}
      <select
        className={cn(
          'w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-sm text-foreground',
          'focus:outline-none focus:border-border-light focus:ring-1',
          'transition-colors duration-150 cursor-pointer',
          error && 'border-error/50',
          className
        )}
        style={{ '--tw-ring-color': 'var(--focus-ring)' }}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}
