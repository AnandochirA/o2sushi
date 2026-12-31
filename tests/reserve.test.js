import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateReservation, ownerSms, normalizePhone } from '../src/lib/reservation.js';
import { handleReservation, alertStatus, ownerPhones } from '../src/lib/reserve-handler.js';

const site = JSON.parse(readFileSync(new URL('../src/data/site.json', import.meta.url)));
const now = new Date('2026-12-17T10:00:00-08:00'); // Thu 10 AM in Albany
const good = { name: 'Jane Doe', phone: '(510) 555-0123', party: '4', date: '2026-12-18', time: '18:30', notes: 'High chair please' }; // Fri

test('weekends are walk-in only', () => {
  for (const date of ['2026-12-19', '2026-12-20']) { // Sat, Sun: open, but walk-in
    const r = validateReservation({ ...good, date }, site, now);
    assert.equal(r.ok, false);
    assert.equal(r.errors.date, site.reservations.walkInNote);
  }
});

test('requests are taken Wednesday to Friday only', () => {
  assert.equal(validateReservation({ ...good, date: '2026-12-30' }, site, now).ok, true); // Wed
  assert.equal(validateReservation({ ...good, date: '2026-12-31' }, site, now).ok, true); // Thu
  assert.equal(validateReservation({ ...good, date: '2026-12-21' }, site, now).ok, false); // Mon: closed
  assert.equal(validateReservation({ ...good, date: '2026-12-22' }, site, now).ok, false); // Tue: closed
});

test('seatings run 5 PM to 9 PM', () => {
  assert.equal(validateReservation({ ...good, time: '17:00' }, site, now).ok, true);
  assert.equal(validateReservation({ ...good, time: '20:15' }, site, now).ok, true);
  assert.equal(validateReservation({ ...good, time: '21:00' }, site, now).ok, true);
  assert.ok(validateReservation({ ...good, time: '21:15' }, site, now).errors.time);
  assert.ok(validateReservation({ ...good, time: '16:45' }, site, now).errors.time);
});

test('no requests on a holiday closure (sample: December 23 to 25)', () => {
  const special = ['2026-12-23', '2026-12-24', '2026-12-25'].map((date) => ({ date, closed: true, note: 'Christmas' }));
  const closedSite = { ...site, hours: { ...site.hours, special } };
  for (const date of ['2026-12-23', '2026-12-24', '2026-12-25']) {
    assert.equal(validateReservation({ ...good, date }, closedSite, now).ok, false, date);
  }
});

test('same-day requests need an hour’s notice', () => {
  const thuAfternoon = new Date('2026-12-17T17:20:00-08:00');
  const r = validateReservation({ ...good, date: '2026-12-17', time: '18:00' }, site, thuAfternoon);
  assert.ok(r.errors.time);
  assert.equal(validateReservation({ ...good, date: '2026-12-17', time: '18:30' }, site, thuAfternoon).ok, true);
});

test('phone normalisation', () => {
  assert.equal(normalizePhone('510-555-0123'), '+15105550123');
  assert.equal(normalizePhone('+1 (510) 555 0123'), '+15105550123');
  assert.equal(normalizePhone('555-0123'), null);
});

test('valid request', () => {
  const r = validateReservation(good, site, now);
  assert.equal(r.ok, true);
  assert.equal(r.value.phone, '+15105550123');
  assert.equal(r.value.party, 4);
});

test('rejects past date, closed time, oversize party, bad phone', () => {
  const r = validateReservation({ ...good, date: '2026-12-10', party: '40', phone: '123' }, site, now);
  assert.equal(r.ok, false);
  assert.ok(r.errors.date && r.errors.party && r.errors.phone);
  const t = validateReservation({ ...good, time: '10:30' }, site, now); // lunchtime: closed
  assert.ok(t.errors.time);
});

test('owner text is compact, readable and strips links and line breaks', () => {
  const r = validateReservation({ ...good, name: 'Jane\nDoe', notes: 'see https://spam.example now' }, site, now);
  const sms = ownerSms(r.value, site);
  assert.equal(
    sms,
    'O2 Sushi: new table request\nFri Dec 18, 6:30 PM - party of 4\nJane Doe\n(510) 555-0123\nNote: see [link removed] now\nText the guest to confirm.',
  );
});

const post = (body, headers = {}) =>
  new Request('https://o2sushi.example/api/reserve', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', origin: 'https://o2sushi.example', ...headers },
    body: JSON.stringify(body),
  });

const env = {
  TWILIO_ACCOUNT_SID: 'ACtest',
  TWILIO_AUTH_TOKEN: 'secret',
  TWILIO_FROM: '+15105550000',
  OWNER_PHONES: '+15105551111, 510-555-2222',
};

test('handler texts every owner phone through Twilio', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 });
  };
  const res = await handleReservation(post(good), env, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /Accounts\/ACtest\/Messages\.json$/);
  const body = new URLSearchParams(calls[1].init.body);
  assert.equal(body.get('To'), '+15105552222');
  assert.equal(body.get('From'), '+15105550000');
  assert.match(body.get('Body'), /party of 4/);
});

const plivoEnv = {
  PLIVO_AUTH_ID: 'MAtest',
  PLIVO_AUTH_TOKEN: 'secret',
  PLIVO_FROM: '+15105550000',
  OWNER_PHONES: '+15105551111, 510-555-2222',
};

test('handler texts every owner phone through Plivo', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ api_id: 'a1', message: 'message(s) queued', message_uuid: ['m1'] }), { status: 202 });
  };
  const res = await handleReservation(post(good), plivoEnv, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.plivo.com/v1/Account/MAtest/Message/');
  assert.equal(calls[0].init.headers.authorization, `Basic ${btoa('MAtest:secret')}`);
  assert.equal(calls[0].init.headers['content-type'], 'application/json');
  const body = JSON.parse(calls[1].init.body);
  assert.equal(body.src, '+15105550000');
  assert.equal(body.dst, '+15105552222');
  assert.match(body.text, /party of 4/);
});

test('handler: Plivo can send from a Powerpack instead of one number', async () => {
  let body;
  const fakeFetch = async (url, init) => ((body = JSON.parse(init.body)), new Response('{}', { status: 202 }));
  const env2 = { ...plivoEnv, PLIVO_FROM: '', PLIVO_POWERPACK_UUID: 'pp-123' };
  const res = await handleReservation(post(good), env2, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(body.powerpack_uuid, 'pp-123');
  assert.equal(body.src, undefined);
});

test('handler: a Plivo error is never reported as sent', async () => {
  const fakeFetch = async () => new Response(JSON.stringify({ api_id: 'a1', error: 'invalid src' }), { status: 400 });
  const res = await handleReservation(post(good), plivoEnv, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 502);
});

test('handler: half-filled Plivo settings count as not configured', async () => {
  const res = await handleReservation(post(good), { ...plivoEnv, PLIVO_AUTH_TOKEN: '' }, site, { fetch: async () => new Response('{}'), now });
  assert.equal(res.status, 503);
});

test('handler: honeypot gets fake success and sends nothing', async () => {
  let sent = 0;
  const res = await handleReservation(post({ ...good, company: 'x' }), env, site, { fetch: async () => (sent++, new Response('{}')), now });
  assert.equal(res.status, 200);
  assert.equal(sent, 0);
});

test('handler: invalid input returns field errors', async () => {
  const res = await handleReservation(post({ ...good, phone: '1' }), env, site, { fetch: async () => new Response('{}'), now });
  assert.equal(res.status, 422);
  assert.ok((await res.json()).errors.phone);
});

test('handler: never claims success when every text fails', async () => {
  const res = await handleReservation(post(good), env, site, { fetch: async () => new Response('no', { status: 400 }), now });
  assert.equal(res.status, 502);
});

test('handler: not configured is a clear 503', async () => {
  const res = await handleReservation(post(good), {}, site, { fetch: async () => new Response('{}'), now });
  assert.equal(res.status, 503);
});

test('handler: cross-origin post is refused', async () => {
  const res = await handleReservation(post(good, { origin: 'https://evil.example' }), env, site, { now });
  assert.equal(res.status, 403);
});

test('handler: no-JS form post redirects to thanks page', async () => {
  const req = new Request('https://o2sushi.example/api/reserve', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(good),
  });
  const res = await handleReservation(req, env, site, { fetch: async () => new Response('{}', { status: 201 }), now });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/reserve/thanks/');
});

test('handler: no-JS form post with a problem returns to the form with a reason', async () => {
  const req = new Request('https://o2sushi.example/api/reserve', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...good, date: '2026-12-19' }), // a Saturday: walk-in only
  });
  const res = await handleReservation(req, env, site, { now });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/reserve/?error=invalid#error-invalid');
});

// ------------------------------------------------------------ Telegram

const telegramEnv = {
  TELEGRAM_BOT_TOKEN: '7123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw',
  TELEGRAM_CHAT_ID: '123456789',
};
const telegramOk = () => new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 });

test('handler alerts the owner on Telegram: bold title, tappable +1 number', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return telegramOk();
  };
  const res = await handleReservation(post({ ...good, notes: 'Birthday <3 & cake' }), telegramEnv, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://api.telegram.org/bot${telegramEnv.TELEGRAM_BOT_TOKEN}/sendMessage`);
  assert.ok(calls[0].init.signal instanceof AbortSignal, 'the call has a time limit');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.chat_id, '123456789');
  assert.equal(body.parse_mode, 'HTML');
  assert.ok(body.text.startsWith(`<b>${site.name}: new table request</b>\n`));
  assert.match(body.text, /party of 4/);
  assert.match(body.text, /\n\+1 510-555-0123\n/);
  assert.match(body.text, /Birthday &lt;3 &amp; cake/, 'guest text is escaped');
});

test('handler: Telegram wins over a text when both are set up, and each chat is alerted once', async () => {
  const urls = [];
  const fakeFetch = async (url) => {
    urls.push(url);
    return telegramOk();
  };
  const both = { ...plivoEnv, ...telegramEnv, TELEGRAM_CHAT_ID: '123456789, 123456789' };
  const res = await handleReservation(post(good), both, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /^https:\/\/api\.telegram\.org\//);
});

test('handler: if Telegram can’t read the formatting, the alert goes again as plain text', async () => {
  const bodies = [];
  const fakeFetch = async (url, init) => {
    bodies.push(JSON.parse(init.body));
    return bodies.length === 1
      ? new Response(JSON.stringify({ ok: false, error_code: 400, description: "Bad Request: can't parse entities" }), { status: 400 })
      : telegramOk();
  };
  const res = await handleReservation(post(good), telegramEnv, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].parse_mode, undefined);
  assert.ok(bodies[1].text.startsWith(`${site.name}: new table request\n`));
});

test('handler: a Telegram error is never reported as sent, and never logs the token', async () => {
  const logged = [];
  const orig = console.error;
  console.error = (...a) => logged.push(a.join(' '));
  try {
    const fakeFetch = async () => new Response(JSON.stringify({ ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' }), { status: 403 });
    const res = await handleReservation(post(good), telegramEnv, site, { fetch: fakeFetch, now });
    assert.equal(res.status, 502);
  } finally {
    console.error = orig;
  }
  assert.match(logged.join('\n'), /bot was blocked/);
  assert.ok(!logged.join('\n').includes(telegramEnv.TELEGRAM_BOT_TOKEN));
});

// ------------------------------------------------------------ status check

test('status: nothing set up asks for the Telegram settings', () => {
  const s = alertStatus({});
  assert.equal(s.ready, false);
  assert.equal(s.provider, null);
  assert.deepEqual(s.missing, ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID']);
});

test('status: Telegram set up is ready, and shows no token or chat ID', () => {
  const s = alertStatus(telegramEnv);
  assert.deepEqual(s, { ready: true, provider: 'telegram', recipients: 1, dryRun: false, missing: [], problems: [] });
  const json = JSON.stringify(s);
  for (const secret of Object.values(telegramEnv)) assert.ok(!json.includes(secret));
});

test('status: half-filled or mistyped Telegram settings are not ready', () => {
  assert.deepEqual(alertStatus({ TELEGRAM_CHAT_ID: '123456789' }).missing, ['TELEGRAM_BOT_TOKEN']);
  const bad = alertStatus({ TELEGRAM_BOT_TOKEN: 'my-token', TELEGRAM_CHAT_ID: 'owner, -1001234567890' });
  assert.equal(bad.ready, false);
  assert.equal(bad.recipients, 2);
  assert.equal(bad.problems.length, 2);
  assert.equal(alertStatus({ ...telegramEnv, SMS_DRY_RUN: '1' }).ready, false);
});

test('status: a full Plivo setup is ready, and shows no keys or numbers', () => {
  const s = alertStatus(plivoEnv);
  assert.deepEqual(s, { ready: true, provider: 'plivo', recipients: 2, dryRun: false, missing: [], problems: [] });
  const json = JSON.stringify(s);
  for (const secret of ['MAtest', 'secret', '5105550000', '5105551111', '5105552222']) assert.ok(!json.includes(secret), secret);
});

test('status: half-filled texts and bad numbers are not ready', () => {
  assert.deepEqual(alertStatus({ PLIVO_AUTH_ID: 'MAtest', OWNER_PHONES: '5105551111' }).missing, ['PLIVO_AUTH_TOKEN', 'PLIVO_FROM']);
  const bad = alertStatus({ ...plivoEnv, PLIVO_FROM: 'my number', OWNER_PHONES: '5105551111, 555-12' });
  assert.equal(bad.ready, false);
  assert.equal(bad.recipients, 1);
  assert.equal(bad.problems.length, 2);
});

test('owner phones: any separator, any format, each number texted once', async () => {
  assert.deepEqual(ownerPhones({ OWNER_PHONES: '510-555-1111; +1 (510) 555-1111\n5105552222' }), { valid: ['+15105551111', '+15105552222'], invalid: 0 });
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push(init);
    return new Response(JSON.stringify({ message_uuid: ['m1'] }), { status: 202 });
  };
  const res = await handleReservation(post(good), { ...plivoEnv, PLIVO_FROM: '(510) 555-0000', OWNER_PHONES: '510-555-1111; 5105551111' }, site, { fetch: fakeFetch, now });
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].body).src, '+15105550000');
  assert.ok(calls[0].signal instanceof AbortSignal, 'the provider call has a time limit');
});
