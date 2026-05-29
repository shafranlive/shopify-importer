import { cn } from '../../lib/utils';

export function Table({ children, className }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full text-sm', className)}>
        {children}
      </table>
    </div>
  );
}

export function Thead({ children }) {
  return (
    <thead>
      <tr className="border-b border-border">
        {children}
      </tr>
    </thead>
  );
}

export function Th({ children, className }) {
  return (
    <th className={cn('px-4 py-3 text-left text-xs font-medium text-foreground-3 uppercase tracking-wide whitespace-nowrap', className)}>
      {children}
    </th>
  );
}

export function Tbody({ children }) {
  return <tbody className="divide-y divide-border">{children}</tbody>;
}

export function Tr({ children, className, onClick }) {
  return (
    <tr
      className={cn('hover:bg-surface-2/50 transition-colors', onClick && 'cursor-pointer', className)}
      onClick={onClick}
    >
      {children}
    </tr>
  );
}

export function Td({ children, className }) {
  return (
    <td className={cn('px-4 py-3 text-foreground-2 whitespace-nowrap', className)}>
      {children}
    </td>
  );
}
