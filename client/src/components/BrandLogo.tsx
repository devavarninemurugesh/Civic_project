import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

export function BrandLogo({
  inverted = false,
  className,
}: {
  inverted?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'flex h-8 w-8 items-center justify-center rounded-md',
          inverted ? 'bg-teal text-white' : 'bg-navy text-white'
        )}
      >
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
      </div>
      <span
        className={cn(
          'text-lg font-bold tracking-tight',
          inverted ? 'text-white' : 'text-navy'
        )}
      >
        CivicFix
      </span>
    </div>
  );
}
