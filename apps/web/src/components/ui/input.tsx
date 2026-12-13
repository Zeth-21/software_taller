import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'flex h-10 w-full rounded-sm border border-[#2D313B] bg-[#0B0D11] px-3.5 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 transition-all hover:border-[#3E4351] focus:border-[#F5B400] focus:bg-[#0E1016] focus:outline-none focus:ring-2 focus:ring-[#F5B400]/20 disabled:cursor-not-allowed disabled:bg-zinc-900 disabled:text-zinc-500',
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
        'flex min-h-[88px] w-full rounded-sm border border-[#2D313B] bg-[#0B0D11] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 transition-all hover:border-[#3E4351] focus:border-[#F5B400] focus:bg-[#0E1016] focus:outline-none focus:ring-2 focus:ring-[#F5B400]/20',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(
          'flex h-10 w-full appearance-none rounded-sm border border-[#2D313B] bg-[#0B0D11] px-3.5 pr-9 text-sm text-zinc-100 transition-all hover:border-[#3E4351] focus:border-[#F5B400] focus:bg-[#0E1016] focus:outline-none focus:ring-2 focus:ring-[#F5B400]/20 disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F5B400]"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
          clipRule="evenodd"
        />
      </svg>
    </div>
  );
}

export function FormField({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-300">
          {label}
          {required && <span className="ml-1 text-[#F5B400]">*</span>}
        </label>
        {hint && <span className="text-[10px] text-zinc-500">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
