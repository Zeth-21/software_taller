import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'flex h-10 w-full rounded-sm border border-[#2D313B] bg-[#0E1014] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#F5B400] focus:outline-none focus:ring-1 focus:ring-[#F5B400] disabled:bg-zinc-900 disabled:text-zinc-500',
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'flex min-h-[84px] w-full rounded-sm border border-[#2D313B] bg-[#0E1014] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#F5B400] focus:outline-none focus:ring-1 focus:ring-[#F5B400]',
        className,
      )}
      {...props}
    />
  );
}
