// A small hand-kept sitemap: the site has only a few public pages.
import { SITE_URL } from '../lib/site-url.js';

const pages = ['/', '/menu/', '/reserve/', '/order/', '/visit/', '/contact/', '/privacy/', '/terms/'];

export function GET() {
  const urls = pages.map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
