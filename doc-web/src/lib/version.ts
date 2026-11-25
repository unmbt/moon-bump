declare const __MOON_BUMP_VERSION__: string | undefined;

/**
 * Current moon-bump package version, automatically synced from the repository's
 * root `moon.mod` at build/dev time via Vite `define`.
 */
export const MOON_BUMP_VERSION: string =
  typeof __MOON_BUMP_VERSION__ === 'string' && __MOON_BUMP_VERSION__.length > 0
    ? __MOON_BUMP_VERSION__
    : '0.1.6';
