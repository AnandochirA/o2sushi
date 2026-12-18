import { defineConfig } from 'astro/config';

// The public address. Set SITE_URL in the Vercel project once the domain is
// live (for example https://o2sushi.com). Until then Vercel's own production
// address is used, and vercel.json keeps *.vercel.app out of search engines.
const site =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  'http://localhost:4321';

export default defineConfig({
  site,
  // The CSS is small: inline it so first paint doesn't wait for a stylesheet.
  build: { inlineStylesheets: 'always' },
});
