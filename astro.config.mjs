import { defineConfig } from 'astro/config';
import siteData from './src/data/site.json' with { type: 'json' };

// The public address. Set SITE_URL in the Vercel project once the domain is
// live (for example https://o2sushi.com). Until then Vercel's own production
// address is used, and vercel.json keeps *.vercel.app out of search engines.
const site =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  'http://localhost:4321';

// Content Security Policy. Astro writes it into every page as a <meta> tag and
// hashes each inline script and <style> block it emits, so only this site's own
// code runs. The optional Turnstile bot check is the one outside source.
const turnstile = Boolean(siteData.reservations?.turnstileSiteKey);
const cloudflare = 'https://challenges.cloudflare.com';
const csp = {
  directives: [
    "default-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${turnstile ? ` ${cloudflare}` : ''}`,
    `frame-src ${turnstile ? cloudflare : "'none'"}`,
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "manifest-src 'self'",
  ],
  scriptDirective: { resources: ["'self'", ...(turnstile ? [cloudflare] : [])] },
  // The pages set CSS custom properties in style="" attributes (marquee speeds,
  // image focus points), and the animations write inline styles, so attributes stay allowed.
  styleDirective: {
    resources: [
      { resource: "'self'", kind: 'element' },
      { resource: "'unsafe-inline'", kind: 'attribute' },
    ],
  },
};

export default defineConfig({
  site,
  // The CSS is small: inline it so first paint doesn't wait for a stylesheet.
  build: { inlineStylesheets: 'always' },
  // Start loading the next page when a pointer rests on a link (and, from
  // ui.js, the moment a finger lands on one), so pages open instantly.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  security: { csp },
  // No Markdown pages here, and Shiki's inline styles would clash with the CSP.
  markdown: { syntaxHighlight: false },
});
