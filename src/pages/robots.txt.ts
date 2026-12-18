// robots.txt, pointing at the sitemap on whatever address the site is served
// from (SITE_URL). The vercel.app preview addresses are kept out of search
// engines separately, by the X-Robots-Tag header in vercel.json.
import { SITE_URL } from '../lib/site-url.js';

export function GET() {
  const body = ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /reserve/thanks/', '', `Sitemap: ${SITE_URL}/sitemap.xml`, ''].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
