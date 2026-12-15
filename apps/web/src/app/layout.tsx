import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { siteUrl } from '@/lib/seo';
import { getSite } from '@/lib/umbraco';
import { SiteProvider } from '@/lib/site-context';
import { getT } from '@/lib/i18n';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import './globals.css';

export const metadata: Metadata = { metadataBase: new URL(siteUrl) };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render per request so `next build` never needs a live Umbraco; the fetch itself is
  // still served from the tagged data cache.
  await connection();
  const [site, t] = await Promise.all([getSite(), getT('Common')]);

  return (
    <html lang={site?.culture ?? 'en-US'}>
      <body>
        <SiteProvider site={site}>
          <Header homeLabel={t('Common.Home')} menuLabel={t('Common.Menu')} />
          <main>{children}</main>
          <Footer site={site} />
        </SiteProvider>
      </body>
    </html>
  );
}
