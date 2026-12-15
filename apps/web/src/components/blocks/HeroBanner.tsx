import Image from 'next/image';
import type { HeroBannerElementModel } from '@/api';
import { Button } from '@/components/ui/Button';
import { linkHref } from '@/lib/link';

export function HeroBanner({ properties }: HeroBannerElementModel) {
  const background = properties?.background?.[0];
  const buttons = properties?.buttons ?? [];

  return (
    <section className="relative isolate overflow-hidden bg-gray-900 text-white">
      {background && (
        <Image
          src={background.url}
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover opacity-60"
        />
      )}
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32 lg:px-8 lg:py-40">
        <div className="max-w-2xl">
          {properties?.title && (
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
              {properties.title}
            </h1>
          )}
          {properties?.text && (
            <p className="mt-6 text-lg whitespace-pre-line text-gray-200 sm:text-xl">
              {properties.text}
            </p>
          )}
          {buttons.length > 0 && (
            <div className="mt-10 flex flex-wrap items-center gap-4">
              {buttons.map((link, i) => (
                <Button
                  key={i}
                  href={linkHref(link)}
                  target={link.target}
                  variant={i === 0 ? 'secondary' : 'outline'}
                  size="lg"
                >
                  {link.title}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
