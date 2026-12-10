export const IS_PORTABLE_EDITION: boolean =
  import.meta.env.VITE_LOGOS_PORTABLE === 'true' ||
  (typeof window !== 'undefined' && (window as any).__LOGOS_PORTABLE__ === true);

export const FORMAL_APP_VERSION = '1.8.5';
export const PORTABLE_APP_VERSION = '1.0.14';
export const EDITION_APP_VERSION = IS_PORTABLE_EDITION ? PORTABLE_APP_VERSION : FORMAL_APP_VERSION;

export function storagePrefix(baseKey: string): string {
  return IS_PORTABLE_EDITION ? `portable_${baseKey}` : baseKey;
}
