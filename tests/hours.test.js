import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getStatus, bookableTimes, hoursRows, formatTime, openingHoursSpec, dayRangeText, upcomingClosures, dateRangeText } from '../src/lib/hours.js';

const TZ = 'America/Los_Angeles';
const daily = (open, close) =>
  Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [{ open, close }]]));
const brunch = { weekly: daily('08:00', '15:00'), special: [] };

// 2026-12-17 is a Thursday. PST = UTC-8 in December.
const at = (isoLocal) => new Date(`${isoLocal}-08:00`);

test('formatTime', () => {
  assert.equal(formatTime('08:00'), '8 AM');
  assert.equal(formatTime('15:30'), '3:30 PM');
  assert.equal(formatTime('12:00'), 'Noon');
  assert.equal(formatTime('00:00'), 'Midnight');
});

test('before opening', () => {
  const s = getStatus(brunch, TZ, at('2026-12-17T07:10'));
  assert.equal(s.open, false);
  assert.equal(s.detail, 'opens 8 AM');
});

test('open mid-service', () => {
  const s = getStatus(brunch, TZ, at('2026-12-17T10:00'));
  assert.deepEqual([s.open, s.label, s.detail], [true, 'Open now', 'until 3 PM']);
});

test('closing soon', () => {
  const s = getStatus(brunch, TZ, at('2026-12-17T14:45'));
  assert.equal(s.label, 'Closing soon');
});

test('after close opens tomorrow', () => {
  const s = getStatus(brunch, TZ, at('2026-12-17T16:00'));
  assert.deepEqual([s.open, s.detail], [false, 'opens tomorrow 8 AM']);
});

test('uses restaurant time zone, not the visitor’s', () => {
  // 10:00 in Albany is 18:00 UTC; status must say open whatever the machine TZ is.
  const s = getStatus(brunch, TZ, new Date('2026-12-17T18:00:00Z'));
  assert.equal(s.open, true);
});

test('split service: between lunch and dinner', () => {
  const hours = { weekly: Object.fromEntries(Object.keys(daily()).map((d) => [d, [{ open: '08:00', close: '15:00' }, { open: '17:00', close: '21:00' }]])), special: [] };
  const s = getStatus(hours, TZ, at('2026-12-17T16:00'));
  assert.deepEqual([s.open, s.detail], [false, 'opens 5 PM']);
});

test('slot past midnight stays open after midnight', () => {
  const hours = { weekly: daily('18:00', '01:00'), special: [] };
  const s = getStatus(hours, TZ, at('2026-12-18T00:30'));
  assert.deepEqual([s.open, s.detail], [true, 'until 1 AM']);
});

test('special closed date', () => {
  const hours = { ...brunch, special: [{ date: '2026-12-25', closed: true, note: 'Christmas Day' }] };
  const s = getStatus(hours, TZ, at('2026-12-25T10:00'));
  assert.deepEqual([s.open, s.label, s.note, s.detail], [false, 'Closed today', 'Christmas Day', 'opens tomorrow 8 AM']);
});

test('closed day skips to next open day by name', () => {
  const weekly = daily('08:00', '15:00');
  weekly.fri = [];
  weekly.sat = [];
  const s = getStatus({ weekly, special: [] }, TZ, at('2026-12-17T16:00')); // Thu after close
  assert.equal(s.detail, 'opens Sunday 8 AM');
});

test('bookable times respect last seating and lead time', () => {
  const future = bookableTimes(brunch, TZ, '2026-12-19', { now: at('2026-12-17T10:00') });
  assert.equal(future[0], '08:00');
  assert.equal(future.at(-1), '14:15'); // 3 PM close minus 45 min
  const today = bookableTimes(brunch, TZ, '2026-12-17', { now: at('2026-12-17T10:05') });
  assert.equal(today[0], '11:15'); // 10:05 + 60 min lead, next 15-min slot
  assert.deepEqual(bookableTimes(brunch, TZ, '2026-12-16', { now: at('2026-12-17T10:00') }), []);
});

test('hours rows collapse identical days', () => {
  assert.deepEqual(hoursRows(brunch), [{ days: [1, 2, 3, 4, 5, 6, 0], label: 'Every day', text: '8 AM – 3 PM' }]);
});

test('schema spec has one entry per day', () => {
  assert.equal(openingHoursSpec(brunch).length, 7);
});

// O2 Sushi's own week: dinner Wednesday to Sunday, closed Monday and Tuesday.
const site = JSON.parse(readFileSync(new URL('../src/data/site.json', import.meta.url)));

test('O2 Sushi: hours rows', () => {
  assert.deepEqual(hoursRows(site.hours), [
    { days: [1, 2], label: 'Mon – Tue', text: 'Closed' },
    { days: [3, 4, 5, 6, 0], label: 'Wed – Sun', text: '5 PM – 9 PM' },
  ]);
});

test('O2 Sushi: Monday evening says it opens Wednesday', () => {
  const s = getStatus(site.hours, TZ, at('2026-12-28T18:00')); // Mon
  assert.deepEqual([s.open, s.detail], [false, 'opens Wednesday 5 PM']);
});

// A sample holiday closure on the real weekly hours (the live closure dates come and go).
const christmas = ['2026-12-23', '2026-12-24', '2026-12-25'].map((date) => ({ date, closed: true, note: 'Christmas' }));
const sushiChristmas = { weekly: site.hours.weekly, special: christmas };

test('O2 Sushi: a Christmas closure week reopens Saturday', () => {
  const mon = getStatus(sushiChristmas, TZ, at('2026-12-21T18:00'));
  assert.equal(mon.detail, 'opens Saturday 5 PM');
  const wed = getStatus(sushiChristmas, TZ, at('2026-12-23T18:00'));
  assert.deepEqual([wed.open, wed.label, wed.detail], [false, 'Closed today', 'opens Saturday 5 PM']);
});

test('O2 Sushi: open Saturday night, closing soon at 8:40', () => {
  const s = getStatus(site.hours, TZ, at('2026-12-19T20:40'));
  assert.deepEqual([s.open, s.label, s.detail], [true, 'Closing soon', 'until 9 PM']);
});

test('O2 Sushi: Sunday after close opens Wednesday', () => {
  const s = getStatus(site.hours, TZ, at('2026-12-27T21:30'));
  assert.equal(s.detail, 'opens Wednesday 5 PM');
});

test('day range text', () => {
  assert.equal(dayRangeText(['wed', 'thu', 'fri']), 'Wednesday to Friday');
  assert.equal(dayRangeText(['sat', 'sun']), 'Saturday and Sunday');
  assert.equal(dayRangeText(['mon', 'wed', 'fri']), 'Monday, Wednesday, Friday');
  assert.equal(dayRangeText(['wed', 'thu', 'fri', 'sat', 'sun']), 'Wednesday to Sunday');
});

test('upcoming closures merge back-to-back days and say when we reopen', () => {
  const hours = { weekly: site.hours.weekly, special: [
    { date: '2026-12-23', closed: true, note: 'Christmas' },
    { date: '2026-12-24', closed: true, note: 'Christmas' },
    { date: '2026-12-25', closed: true, note: 'Christmas' },
    { date: '2026-12-31', slots: [{ open: '17:00', close: '20:00' }], note: 'New Year’s Eve' },
  ] };
  assert.deepEqual(upcomingClosures(hours, '2026-12-20'), [
    { from: '2026-12-23', to: '2026-12-25', note: 'Christmas', text: 'Closed Dec 23–25 for Christmas', back: 'Back Saturday, Dec 26 at 5 PM' },
  ]);
  assert.equal(upcomingClosures(hours, '2026-12-24')[0].from, '2026-12-23'); // still showing on the 24th
  assert.deepEqual(upcomingClosures(hours, '2026-12-26'), []);
  assert.equal(dateRangeText('2026-12-31', '2027-01-02'), 'Dec 31 – Jan 2');
  assert.equal(dateRangeText('2026-12-25', '2026-12-25'), 'Dec 25');
});
