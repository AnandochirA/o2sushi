// The site's public address, from astro.config.mjs (SITE_URL, else Vercel's
// production address). Everything that prints an absolute URL (canonical
// links, the sitemap, structured data) goes through here, so the address is
// set in exactly one place: the Vercel project's SITE_URL variable.
import site from '../data/site.json';

export const SITE_URL = String(import.meta.env.SITE || site.url || 'http://localhost:4321').replace(/\/$/, '');

/** site.json with the resolved address filled in. */
export const siteData = { ...site, url: SITE_URL };
