import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookCtaFor, bookCta, bookingOnline } from '../src/lib/booking.js';

const site = { phone: '+15105550123', reservations: { online: true } };

test('booking buttons go to the booking page while booking is online', () => {
  assert.deepEqual(bookCtaFor(site), { href: '/reserve/', label: 'Book a table' });
});

test('booking buttons call the restaurant while booking is off', () => {
  const off = { ...site, reservations: { online: false } };
  assert.deepEqual(bookCtaFor(off), { href: 'tel:+15105550123', label: 'Call to book', icon: 'phone' });
});

test('the live settings and the buttons agree', () => {
  assert.equal(bookCta().href.startsWith('tel:'), !bookingOnline);
});
