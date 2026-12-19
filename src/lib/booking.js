// Where the "Book a table" buttons go. While online booking is switched off
// (reservations.online is false in site.json) they become "Call to book"
// buttons that ring the restaurant, so the main call to action never lands on
// a "coming soon" page. Flip the setting back to true and every button
// returns to the booking page, with nothing else to change.
import site from '../data/site.json' with { type: 'json' };

/** Props for a booking <Button>, for the given site settings. Online, the button keeps its own icon. */
export function bookCtaFor(s, label = 'Book a table') {
  return s.reservations?.online !== false
    ? { href: '/reserve/', label }
    : { href: `tel:${s.phone}`, label: 'Call to book', icon: 'phone' };
}

export const bookingOnline = site.reservations?.online !== false;

/** Props for a booking <Button>: the booking page when it's on, the phone when it's off. */
export const bookCta = (label) => bookCtaFor(site, label);
