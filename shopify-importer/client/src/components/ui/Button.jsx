import { cn } from '../../lib/utils';

export function Button({ children, className, variant = 'primary', size = 'md', disabled, loading, onClick, type = 'button', ...props }) {
  const variants = {
    primary: 'bg-accent text-accent-fg hover:opacity-90 font-medium',
    secondary: 'bg-surface-2 text-foreground border border-border hover:bg-surface-3',
    ghost: 'text-foreground-2 hover:text-foreground hover:bg-surface-2',
    danger: 'bg-error/10 text-error border border-error/30 hover:bg-error/20',
    outline: 'border border-border text-foreground-2 hover:text-foreground hover:border-border-light',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-md gap-1.5',
    md: 'px-4 py-2 text-sm rounded-lg gap-2',
    lg: 'px-6 py-3 text-sm rounded-lg gap-2',
    icon: 'p-2 rounded-lg',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={cn(
        'inline-flex items-center justify-center transition-all duration-150 cursor-pointer select-none',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-3.5 w-3.5" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
}
