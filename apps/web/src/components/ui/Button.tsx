import type { ReactNode } from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-md font-semibold transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
  {
    variants: {
      variant: {
        primary: 'bg-gray-900 text-white hover:bg-gray-800 focus-visible:ring-gray-900',
        secondary:
          'border border-gray-200 bg-white text-gray-900 hover:bg-gray-50 focus-visible:ring-gray-900',
        outline:
          'border-2 border-current bg-transparent hover:bg-current/10 focus-visible:ring-current',
        ghost: 'text-current hover:bg-current/10 focus-visible:ring-current',
      },
      size: {
        sm: 'px-3 py-1.5 text-xs',
        md: 'px-4 py-2 text-sm',
        lg: 'px-5 py-3 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

type ButtonProps = VariantProps<typeof buttonVariants> & {
  href?: string | null;
  target?: string | null;
  className?: string;
  children: ReactNode;
};

export function Button({ href, target, variant, size, className, children }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (!href) {
    return (
      <button type="button" className={classes}>
        {children}
      </button>
    );
  }
  return (
    <Link
      href={href}
      target={target ?? undefined}
      rel={target === '_blank' ? 'noopener noreferrer' : undefined}
      className={classes}
    >
      {children}
    </Link>
  );
}
