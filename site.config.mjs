/**
 * The one place the production origin is written down.
 *
 * astro.config.mjs cannot import from src/consts.ts (it runs before the TS
 * pipeline), and public/robots.txt is a static file that cannot import
 * anything at all. That is why the origin used to appear three times and had
 * to be kept in sync by hand. Everything now reads this file:
 *
 *   astro.config.mjs      imports SITE_ORIGIN directly
 *   src/consts.ts         re-exports it as SITE.url
 *   src/pages/robots.txt.ts   generates robots.txt from it at build time
 *
 * The site moved here from numaratech.mansurften.workers.dev on 8 December
 * 2026, when numaratech.me went live on Cloudflare. LAUNCH.md records the
 * sequence; the origin was not the only thing that had to change.
 */
export const SITE_ORIGIN = 'https://numaratech.me';

/**
 * True while serving from a temporary workers.dev host. Drives the blanket
 * Disallow in robots.txt, so indexing cannot be switched on by accident if the
 * origin is ever pointed back at workers.dev. The workers.dev host itself is
 * kept out of search permanently by a host rule in public/_headers.
 */
export const IS_TEMPORARY_HOST = new URL(SITE_ORIGIN).hostname.endsWith('.workers.dev');
