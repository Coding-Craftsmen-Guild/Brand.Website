'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { Site } from '@/lib/umbraco';

const SiteContext = createContext<Site | null>(null);

export function SiteProvider({ site, children }: { site: Site | null; children: ReactNode }) {
  return <SiteContext value={site}>{children}</SiteContext>;
}

export const useSite = () => useContext(SiteContext);
