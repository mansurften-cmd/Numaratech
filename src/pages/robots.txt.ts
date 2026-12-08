/**
 * robots.txt, generated so the sitemap URL and the indexing posture both come
 * from site.config.mjs rather than from a hand-maintained static file. This
 * replaces public/robots.txt, which hardcoded the origin.
 */
import type { APIRoute } from 'astro';
import { SITE_ORIGIN, IS_TEMPORARY_HOST } from '../../site.config.mjs';

const temporary = `# Build pointed at a temporary host.
#
# This block is emitted only because site.config.mjs points at a *.workers.dev
# origin, which must not accumulate index history that would later have to be
# unpicked. Point SITE_ORIGIN at the real domain (numaratech.me) and the
# allow-all block below replaces it.
User-agent: *
Disallow: /
`;

const live = `User-agent: *
Allow: /
`;

export const GET: APIRoute = () =>
  new Response(`${IS_TEMPORARY_HOST ? temporary : live}
Sitemap: ${SITE_ORIGIN}/sitemap.xml
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
