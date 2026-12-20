// The delivery apps O2 Sushi is on, DoorDash first. Uber Eats and Grubhub
// appear across the site as soon as their store links are set in site.json
// (links.ubereats, links.grubhub); until then only DoorDash is mentioned.
import site from '../data/site.json' with { type: 'json' };

export function orderAppsFor(links) {
  return [
    { name: 'DoorDash', href: links.doordash },
    { name: 'Uber Eats', href: links.ubereats },
    { name: 'Grubhub', href: links.grubhub },
  ].filter((a) => a.href);
}

/** "DoorDash", "DoorDash and Uber Eats", "DoorDash, Uber Eats and Grubhub" ("or" with conj). */
export function listText(names, conj = 'and') {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ${conj} ${names.at(-1)}`;
}

export const orderApps = orderAppsFor(site.links);
export const otherOrderApps = orderApps.filter((a) => a.name !== 'DoorDash');
export const orderAppNames = (conj) => listText(orderApps.map((a) => a.name), conj);
