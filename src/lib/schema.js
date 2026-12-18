// schema.org structured data, generated from the same data the pages show so it
// can never drift from what visitors see.
import { openingHoursSpec } from './hours.js';

export function restaurantSchema(site, { menuUrl, image } = {}) {
  const a = site.address;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${site.url}/#restaurant`,
    name: site.name,
    description: site.description,
    url: `${site.url}/`,
    telephone: site.phone,
    email: site.email || undefined,
    image,
    priceRange: site.priceRange,
    servesCuisine: site.cuisines,
    acceptsReservations: site.reservations.enabled ? 'True' : 'False',
    hasMenu: menuUrl,
    address: {
      '@type': 'PostalAddress',
      streetAddress: a.street,
      addressLocality: a.city,
      addressRegion: a.region,
      postalCode: a.postalCode,
      addressCountry: a.country,
    },
    openingHoursSpecification: openingHoursSpec(site.hours),
    sameAs: [site.links.instagram, site.links.facebook].filter(Boolean),
    potentialAction: [
      site.links.doordash && {
        '@type': 'OrderAction',
        target: site.links.doordash,
        deliveryMethod: 'http://purl.org/goodrelations/v1#DeliveryModeOwnFleet',
      },
      site.links.doordashPickup && {
        '@type': 'OrderAction',
        target: site.links.doordashPickup,
        deliveryMethod: 'http://purl.org/goodrelations/v1#DeliveryModePickUp',
      },
    ].filter(Boolean),
  };
  if (site.geo) data.geo = { '@type': 'GeoCoordinates', latitude: site.geo.lat, longitude: site.geo.lng };
  return data;
}

export function menuSchema(site, menu, url) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${url}#menu`,
    name: `${site.name} menu`,
    url,
    hasMenuSection: menu.sections.map((s) => ({
      '@type': 'MenuSection',
      name: s.title,
      hasMenuSection: s.groups.map((g) => ({
        '@type': 'MenuSection',
        name: g.title || s.title,
        description: g.note || undefined,
        hasMenuItem: g.items.map((i) => ({
          '@type': 'MenuItem',
          name: i.name,
          description: i.description || undefined,
          offers: [i.price]
            .flat()
            .filter((p) => p != null)
            .map((p) => ({ '@type': 'Offer', price: p.toFixed(2), priceCurrency: 'USD' })),
        })),
      })),
    })),
  };
}

export function breadcrumbSchema(site, trail) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: `${site.url}${t.path}` })),
  };
}
