import { defineComponent } from '@/lib/component';

// The answer lives in a first-party cookie rather than localStorage because a cookie
// expires by itself: after six months the visitor is asked again.
const COOKIE = 'consent';
const MAX_AGE = 60 * 60 * 24 * 182;

const read = () => document.cookie.match(/(?:^|; )consent=(granted|denied)/)?.[1];

const loadAnalytics = (id: string) => {
  const w = window as unknown as { dataLayer: unknown[]; gtag: (...args: unknown[]) => void };
  w.dataLayer = w.dataLayer || [];
  // gtag.js only recognises an `arguments` object; a plain array is silently ignored.
  w.gtag = function () {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments);
  };
  w.gtag('js', new Date());
  w.gtag('config', id);

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
};

// Google sets its cookies on the widest domain it can, so clear the host and its parent.
const clearAnalyticsCookies = () => {
  const host = location.hostname;
  const domains = ['', `; domain=${host}`, `; domain=.${host.split('.').slice(-2).join('.')}`];
  for (const pair of document.cookie.split('; ')) {
    const name = pair.split('=')[0];
    if (!name.startsWith('_ga')) continue;
    for (const domain of domains) document.cookie = `${name}=; path=/; max-age=0${domain}`;
  }
};

defineComponent('[data-component="analytics"]', (bar) => {
  const id = bar.dataset.measurementId!;
  const answer = read();

  if (answer === 'granted') loadAnalytics(id);
  else clearAnalyticsCookies();
  bar.hidden = answer !== undefined;

  bar.querySelectorAll<HTMLElement>('[data-consent]').forEach((button) =>
    button.addEventListener('click', () => {
      const before = read();
      const now = button.dataset.consent!;
      const secure = location.protocol === 'https:' ? '; secure' : '';
      document.cookie = `${COOKIE}=${now}; path=/; max-age=${MAX_AGE}; samesite=lax${secure}`;
      bar.hidden = true;

      if (now === before) return;
      if (now === 'granted') loadAnalytics(id);
      else if (before === 'granted') {
        // A loaded gtag.js cannot be unloaded, so withdrawing consent takes a fresh page. It
        // also writes its cookies again while the page closes, so the next load clears them.
        (window as unknown as Record<string, boolean>)[`ga-disable-${id}`] = true;
        location.reload();
      }
    }),
  );

  document.querySelectorAll('[data-consent-open]').forEach((opener) =>
    opener.addEventListener('click', () => {
      bar.hidden = false;
      bar.focus();
    }),
  );
});
