import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-sm text-xs font-bold uppercase tracking-wider transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B400] disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        default: 'bg-[#F5B400] text-black hover:bg-[#FFC524] shadow-sm shadow-[#F5B400]/20',
        secondary: 'bg-[#1F2229] text-zinc-100 border border-[#2E323C] hover:bg-[#2A2E38]',
        outline:
          'border border-[#F5B400]/60 bg-transparent text-[#F5B400] hover:bg-[#F5B400]/10',
        destructive: 'bg-red-600 text-white hover:bg-red-500',
        ghost: 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-8 px-3 text-[11px]',
        lg: 'h-11 px-6 text-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
