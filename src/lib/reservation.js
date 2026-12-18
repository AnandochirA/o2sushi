// Reservation request: validation and the text message sent to the owner.
// Shared by the browser form (instant feedback) and the server function
// (the only check that counts).

import { bookableTimes, formatTime, zonedParts, addDays, dowOf, DAY_SHORT, DAY_KEYS } from './hours.js';

/** Can this date be booked at all? (Some days are walk-in only.) */
export function isReservableDay(site, ymd) {
  const days = site.reservations.days;
  return !days || days.includes(DAY_KEYS[dowOf(ymd)]);
}

/** Times a guest may pick for `ymd`: opening hours, last seating, lead time, walk-in-only days. */
export function reservableTimes(site, ymd, now = new Date()) {
  if (!isReservableDay(site, ymd)) return [];
  const cfg = site.reservations;
  return bookableTimes(site.hours, site.timezone, ymd, {
    step: cfg.slotMinutes,
    lastSeating: cfg.lastSeatingMinutesBeforeClose,
    minLead: cfg.minLeadMinutes,
    now,
  });
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const LIMITS = { name: 60, notes: 240 };

/** Normalise a US phone number to E.164 (+15105550123); null if it isn't one. */
export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}

/** +15105550123 -> (510) 555-0123 */
export function prettyPhone(e164) {
  const d = e164.replace(/\D/g, '').slice(-10);
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** "2026-12-20" -> "Sun Dec 20" */
export function prettyDate(ymd) {
  const [, m, d] = ymd.split('-').map(Number);
  return `${DAY_SHORT[dowOf(ymd)]} ${MONTHS[m - 1]} ${d}`;
}

const clean = (s, max) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ') // no control characters or line breaks
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

// Links in a guest note are never forwarded to the owner's phone: carriers filter
// texts containing links, and it keeps spam out.
const stripLinks = (s) => s.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]');

/**
 * Validate a request against the restaurant's settings.
 * Returns { ok: true, value } or { ok: false, errors: { field: message } }.
 */
export function validateReservation(input, site, now = new Date()) {
  const cfg = site.reservations;
  const errors = {};
  const value = {};

  value.name = clean(input.name, LIMITS.name);
  if (value.name.length < 2) errors.name = 'Please tell us your name.';

  value.phone = normalizePhone(input.phone);
  if (!value.phone) errors.phone = 'Please enter a 10-digit mobile number.';

  const party = Number.parseInt(input.party, 10);
  if (!Number.isInteger(party) || party < 1) errors.party = 'How many people are coming?';
  else if (party > cfg.maxParty) errors.party = cfg.largePartyNote;
  else value.party = party;

  const date = String(input.date || '');
  const today = zonedParts(now, site.timezone).ymd;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Pick a date.';
  else if (date < today) errors.date = 'That date has already passed.';
  else if (date > addDays(today, cfg.bookAheadDays)) errors.date = `We take requests up to ${cfg.bookAheadDays} days ahead.`;
  else value.date = date;

  const time = String(input.time || '');
  if (value.date && !isReservableDay(site, value.date)) {
    errors.date = cfg.walkInNote;
    delete value.date;
  } else if (value.date) {
    const allowed = reservableTimes(site, value.date, now);
    if (!allowed.length) errors.date = 'There are no times left that day. Please try another date.';
    else if (!allowed.includes(time)) errors.time = 'Pick one of the available times.';
    else value.time = time;
  } else if (!time) {
    errors.time = 'Pick a time.';
  }

  value.notes = stripLinks(clean(input.notes, LIMITS.notes));

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/**
 * The text the owner receives. Plain ASCII keeps it in the GSM-7 alphabet
 * (160 characters per segment instead of 70). The guest's number is on its own
 * line so phones turn it into a tap-to-text / tap-to-call link.
 */
export function ownerSms(r, site) {
  const lines = [
    `${site.name}: new table request`,
    `${prettyDate(r.date)}, ${formatTime(r.time)} - party of ${r.party}`,
    `${r.name}`,
    `${prettyPhone(r.phone)}`,
  ];
  if (r.notes) lines.push(`Note: ${r.notes}`);
  lines.push('Text the guest to confirm.');
  return toGsm(lines.join('\n'));
}

// Replace typographic characters (curly quotes, dashes, ellipsis) with their
// plain equivalents so one stray character doesn't switch the whole message to
// the 70-character encoding. Anything else (a name written in another script,
// an emoji) is kept: getting the guest's name right matters more than cost.
export function toGsm(s) {
  return s
    .replace(/[\u2018\u2019\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201F\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ');
}
