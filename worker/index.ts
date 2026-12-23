/**
 * The Worker behind numaratech.me.
 *
 * Every page, font and image is still a static file that Cloudflare serves
 * without running any code. wrangler.toml sends only /api/* here first; the
 * one thing that lives there is the form endpoint. Anything else that reaches
 * this file is an address with no page, which the static files answer with
 * the site's own 404.
 */
import { handleEnquiry, type EnquiryEnv } from './enquiry';

interface Env extends EnquiryEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/enquiry') return handleEnquiry(request, env);
    if (pathname.startsWith('/api/')) {
      return new Response('Not found\n', {
        status: 404,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'X-Robots-Tag': 'noindex',
        },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
