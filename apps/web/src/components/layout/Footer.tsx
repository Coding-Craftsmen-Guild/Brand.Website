import Image from 'next/image';
import type { Site } from '@/lib/umbraco';

export function Footer({ site }: { site: Site | null }) {
  const logo = site?.footerLogo;
  return (
    <footer className="flex items-center justify-between gap-4 border-t border-gray-200 px-6 py-6 text-sm text-gray-700">
      {logo ? (
        <Image src={logo.url} alt="" width={160} height={32} className="max-h-8 w-auto" />
      ) : (
        <span>{site?.siteName}</span>
      )}
      <span>&copy; {new Date().getFullYear()}</span>
    </footer>
  );
}
