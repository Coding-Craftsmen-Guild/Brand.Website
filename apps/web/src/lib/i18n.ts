import { getDictionary } from '@/lib/umbraco';

// Loads one dictionary namespace (e.g. `Common`) and returns a lookup; a miss renders the key
// so missing translations stay visible.
export async function getT(ns: string, locale?: string) {
  const dictionary = await getDictionary(ns, locale);
  return (key: string) => dictionary[key] || key;
}
