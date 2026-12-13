import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider border',
  {
    variants: {
      variant: {
        default: 'bg-[#F5B400]/15 text-[#F5B400] border-[#F5B400]/40',
        secondary: 'bg-zinc-800/80 text-zinc-300 border-zinc-700',
        success: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
        warning: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
        destructive: 'bg-red-500/15 text-red-400 border-red-500/40',
        purple: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
