/**
 * Resolves public/_headers the way Cloudflare does and asserts the result for
 * representative request paths.
 *
 * This exists because a _headers rule that matches nothing fails silently:
 * there is no error, the header simply never appears. `/*.html` was such a
 * rule — the site builds with trailingSlash 'always', so no request path ever
 * ends in .html and HTML shipped without its cache header for as long as that
 * rule existed.
 *
 * Matching per Cloudflare's docs: every matching rule contributes its headers,
 * and where the same header is set more than once the last matching rule wins.
 * https://developers.cloudflare.com/workers/static-assets/headers/
 *
 * Run: node scripts/check-headers.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const SOURCE = 'public/_headers';

/** Parse into [{ pattern, headers: Map }] in file order. */
function parse(text) {
  const rules = [];
  let current = null;

  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim() || line.trim().startsWith('#')) continue;

    if (!/^\s/.test(line)) {
      current = { pattern: line.trim(), headers: new Map() };
      rules.push(current);
      continue;
    }
    const idx = line.indexOf(':');
    if (idx === -1 || !current) continue;
    current.headers.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim());
  }
  return rules;
}

/**
 * Cloudflare URL matching: * matches any run of characters, including /, and
 * :name matches one label (a run without . or / in the host, without / in the
 * path). A pattern starting with https:// is matched against the whole URL, so
 * it can single out a host; any other pattern is matched against the path.
 */
function matches(pattern, url) {
  const absolute = pattern.startsWith('https://');
  const target = absolute ? url : new URL(url).pathname;
  const hostEnd = absolute ? pattern.indexOf('/', 'https://'.length) : 0;
  let rx = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') { rx += '.*'; continue; }
    if (c === ':' && /[A-Za-z]/.test(pattern[i + 1] ?? '') && !(absolute && i < 'https://'.length)) {
      while (/\w/.test(pattern[i + 1] ?? '')) i++;
      rx += absolute && i < hostEnd ? '[^./]+' : '[^/]+';
      continue;
    }
    rx += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + rx + '$').test(target);
}

/** The host every path-only request below is made against. */
const SITE = 'https://numaratech.me';
/** The Worker's own address, which keeps serving the same files. */
const WORKERS_DEV = 'https://numaratech.mansurften.workers.dev';

function resolve(rules, path, origin = SITE) {
  const out = new Map();
  const hit = [];
  for (const rule of rules) {
    if (!matches(rule.pattern, origin + path)) continue;
    hit.push(rule.pattern);
    for (const [k, v] of rule.headers) out.set(k, v); // later wins
  }
  return { headers: out, hit };
}

const rules = parse(readFileSync(SOURCE, 'utf8'));
const failures = [];
const note = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!ok) failures.push(msg);
};

// Every rule must actually be reachable by some real request path. This is the
// check that would have caught /*.html.
const REAL_PATHS = [
  '/',
  '/about/',
  '/advisory/tax/',
  '/contact/',
  '/insights/closing-the-books-in-five-days/',
  '/fonts/inter-latin-variable.woff2',
  '/_astro/Nav.astro_astro_type_script_index_0_lang.abc123.js',
  '/robots.txt',
  '/sitemap.xml',
  '/favicon.svg',
];

// When a build exists, check against every file it actually emits instead of
// relying on the hand list alone — a new file (an icon, the manifest) would
// otherwise need adding here by hand, and its rule would fail as unreachable.
{
  const dist = new URL('../dist/', import.meta.url);
  const walk = (dir, base = '') => {
    for (const entry of readdirSync(new URL(dir, dist), { withFileTypes: true })) {
      const rel = `${base}/${entry.name}`;
      if (entry.isDirectory()) walk(`${dir}${entry.name}/`, rel);
      else REAL_PATHS.push(rel.endsWith('/index.html') ? rel.slice(0, -'index.html'.length) : rel);
    }
  };
  if (existsSync(dist)) walk('');
}

for (const rule of rules) {
  const reachable = REAL_PATHS.some((p) => [SITE, WORKERS_DEV].some((o) => matches(rule.pattern, o + p)));
  note(reachable, `rule "${rule.pattern}" matches at least one real request path`);
}

// Security headers must reach every page.
const REQUIRED = [
  'Content-Security-Policy',
  'Strict-Transport-Security',
  'X-Content-Type-Options',
  'Referrer-Policy',
  'X-Frame-Options',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
];
for (const path of ['/', '/about/', '/contact/', '/advisory/tax/']) {
  const { headers } = resolve(rules, path);
  for (const h of REQUIRED) note(headers.has(h), `${path} sends ${h}`);
}

// CSP must stay tight in the ways that matter.
const csp = resolve(rules, '/').headers.get('Content-Security-Policy') ?? '';
note(/script-src 'self'(;|$)/.test(csp), "CSP script-src is 'self' with nothing added");
note(!/script-src[^;]*unsafe-inline/.test(csp), "CSP script-src has no 'unsafe-inline'");
note(!/script-src[^;]*unsafe-eval/.test(csp), "CSP script-src has no 'unsafe-eval'");
note(/object-src 'none'/.test(csp), "CSP object-src is 'none'");
note(/frame-ancestors 'none'/.test(csp), "CSP frame-ancestors is 'none'");
note(/base-uri 'self'/.test(csp), "CSP base-uri is 'self'");
note(/font-src 'self'(;|$)/.test(csp), 'CSP font-src is self-hosted only (no Google Fonts)');

// The workers.dev address serves the same files as numaratech.me and must
// never compete with it in search, on every path, for good.
for (const path of ['/', '/about/', '/robots.txt', '/sitemap.xml']) {
  const robots = resolve(rules, path, WORKERS_DEV).headers.get('X-Robots-Tag') ?? '';
  note(/noindex/.test(robots), `${WORKERS_DEV}${path} sends X-Robots-Tag noindex`);
}
const live = resolve(rules, '/').headers.get('X-Robots-Tag');
console.log(live
  ? `NOTE  ${SITE}/ still sends X-Robots-Tag "${live}": indexing is held (LAUNCH.md step 4).`
  : `NOTE  ${SITE}/ sends no X-Robots-Tag: the real domain is open to search engines.`);

// Caching: HTML revalidates, hashed assets are immutable.
const html = resolve(rules, '/about/').headers.get('Cache-Control') ?? '';
note(/must-revalidate/.test(html), `HTML revalidates (/about/ -> "${html}")`);

for (const p of ['/_astro/x.abc123.js', '/fonts/inter.woff2']) {
  const cc = resolve(rules, p).headers.get('Cache-Control') ?? '';
  note(/immutable/.test(cc), `${p} is immutable (-> "${cc}")`);
}

console.log(`\n${failures.length === 0 ? 'OK' : 'FAILED'} — ${failures.length} problem(s)`);
process.exit(failures.length ? 1 : 0);
