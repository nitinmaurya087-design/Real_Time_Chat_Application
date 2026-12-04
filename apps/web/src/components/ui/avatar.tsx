import { cn } from '@/lib/utils';

export function Avatar({
  name,
  online,
  ring,
  size = 'md',
  className,
}: {
  name: string;
  online?: boolean;
  ring?: 'unviewed' | 'viewed' | 'none';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const sizes = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-base',
    xl: 'w-20 h-20 text-xl',
  };

  const ringClass =
    ring === 'unviewed'
      ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
      : ring === 'viewed'
        ? 'ring-2 ring-slate-300 dark:ring-slate-700 ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
        : '';

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <div
        className={cn(
          'rounded-full bg-gradient-to-br from-sky-500 to-teal-500 text-white font-semibold flex items-center justify-center select-none shadow-xs',
          sizes[size],
          ringClass,
        )}
      >
        {name.slice(0, 2).toUpperCase()}
      </div>
      {online && (
        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900" />
      )}
    </div>
  );
}
