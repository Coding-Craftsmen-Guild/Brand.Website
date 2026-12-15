'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';
import { useSite } from '@/lib/site-context';

export function Header({ homeLabel, menuLabel }: { homeLabel: string; menuLabel: string }) {
  const site = useSite();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const logo = site?.headerLogo;
  const navigation = site?.navigation ?? [];

  const links = navigation.map((item) => {
    const current = pathname === item.path || pathname.startsWith(`${item.path}/`);
    return (
      <Link
        key={item.id}
        href={item.path}
        aria-current={current ? 'page' : undefined}
        onClick={() => setOpen(false)}
        className={cn('text-gray-700 hover:text-black', current && 'font-semibold text-black')}
      >
        {item.label}
      </Link>
    );
  });

  return (
    <header className="border-b border-gray-200 bg-white">
      <nav className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <Link href="/" aria-label={homeLabel} className="shrink-0 text-xl font-bold">
            {logo ? (
              <Image src={logo.url} alt="" width={160} height={32} className="h-8 w-auto" />
            ) : (
              site?.siteName
            )}
          </Link>
          <div className="hidden items-center gap-6 md:flex">{links}</div>
          <button
            type="button"
            className="p-2 md:hidden"
            aria-label={menuLabel}
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen(!open)}
          >
            <svg
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
              className="size-6"
              aria-hidden="true"
            >
              <path d={open ? 'M3 3 L15 15 M15 3 L3 15' : 'M2 5 H16 M2 9 H16 M2 13 H16'} />
            </svg>
          </button>
        </div>
        {open && (
          <div id="mobile-nav" className="flex flex-col gap-4 pb-4 md:hidden">
            {links}
          </div>
        )}
      </nav>
    </header>
  );
}
