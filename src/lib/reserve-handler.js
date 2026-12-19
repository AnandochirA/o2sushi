// Server side of the reservation form. Runtime-agnostic (standard Request /
// Response / fetch), wrapped by api/reserve.js for Vercel.
//
// Environment variables (set in the hosting dashboard, never in the repo).
// Texts go through Plivo or Twilio, whichever is set up (Plivo if both are):
//   PLIVO_AUTH_ID                 Plivo Auth ID (from the Plivo console)
//   PLIVO_AUTH_TOKEN              Plivo Auth Token
//   PLIVO_FROM                    The registered Plivo number texts come from (+1...)
//     or PLIVO_POWERPACK_UUID instead of PLIVO_FROM
//   TWILIO_ACCOUNT_SID            Twilio account SID (AC...)
//   TWILIO_AUTH_TOKEN             Twilio auth token
//   TWILIO_FROM                   The verified Twilio number texts come from (+1...)
//     or TWILIO_MESSAGING_SERVICE_SID instead of TWILIO_FROM
//   OWNER_PHONES                  Who gets the text; comma-separated (+15105550123,+1...)
//   TURNSTILE_SECRET_KEY          Optional: Cloudflare Turnstile bot check
//   SMS_DRY_RUN=1                 Optional: log the text instead of sending it

import { validateReservation, ownerSms, normalizePhone } from './reservation.js';

const MIN_FILL_MS = 2500; // humans take longer than this to fill the form

export async function handleReservation(request, env, site, deps = {}) {
  const fetchImpl = deps.fetch || fetch;
  const now = deps.now || new Date();
  const wantsJson = (request.headers.get('accept') || '').includes('application/json');

  const reply = (status, body) => {
    if (wantsJson) {
      return new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
    // Form posted without JavaScript: send the browser to a page. The #fragment
    // lets the static reservation page show the right message with CSS alone.
    const code = encodeURIComponent(body.code || 'invalid');
    const to = body.ok ? '/reserve/thanks/' : `/reserve/?error=${code}#error-${code}`;
    return new Response(null, { status: 303, headers: { location: to } });
  };

  // Same-origin only.
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return reply(403, { ok: false, code: 'origin', message: 'Request blocked.' });
  }

  let input;
  try {
    const type = request.headers.get('content-type') || '';
    input = type.includes('application/json')
      ? await request.json()
      : Object.fromEntries(await request.formData());
  } catch {
    return reply(400, { ok: false, code: 'invalid', message: 'We couldn’t read that request.' });
  }

  // Bots: a filled honeypot or an instant submit gets a fake success and no text.
  const startedAt = Number(input.t);
  if (input.company || (startedAt && now.getTime() - startedAt < MIN_FILL_MS)) {
    return reply(200, { ok: true });
  }

  if (env.TURNSTILE_SECRET_KEY) {
    const passed = await verifyTurnstile(fetchImpl, env.TURNSTILE_SECRET_KEY, input['cf-turnstile-response'], request);
    if (!passed) return reply(400, { ok: false, code: 'bot', message: 'Please complete the check and try again.' });
  }

  const result = validateReservation(input, site, now);
  if (!result.ok) return reply(422, { ok: false, code: 'invalid', errors: result.errors });

  const recipients = ownerPhones(env).valid;
  const text = ownerSms(result.value, site);

  if (env.SMS_DRY_RUN === '1') {
    console.log(`[reserve] dry run, would text ${recipients.join(', ') || '(no OWNER_PHONES set)'}:\n${text}`);
    return reply(200, { ok: true });
  }

  const send = smsSender(env);
  if (!send || !recipients.length) {
    console.error('[reserve] SMS is not configured: set the PLIVO_* (or TWILIO_*) and OWNER_PHONES variables.');
    return reply(503, { ok: false, code: 'unavailable', message: 'Online requests are offline right now.' });
  }

  const results = await Promise.allSettled(recipients.map((to) => send(fetchImpl, env, to, text)));
  const delivered = results.filter((r) => r.status === 'fulfilled').length;
  results
    .filter((r) => r.status === 'rejected')
    .forEach((r) => console.error('[reserve] SMS failed:', r.reason?.message || r.reason));
  // The provider's message IDs let a text be traced in the Plivo (or Twilio) logs.
  const ids = results.filter((r) => r.status === 'fulfilled').map((r) => r.value?.message_uuid?.[0] || r.value?.sid || '?');
  console.log(`[reserve] texted ${delivered} of ${recipients.length} owner phone(s): ${ids.join(' ')}`);

  // One phone getting it is enough; the guest is never told "success" if none did.
  if (!delivered) return reply(502, { ok: false, code: 'unavailable', message: 'We couldn’t send your request.' });
  return reply(200, { ok: true });
}

// The owner phones from OWNER_PHONES (commas, semicolons or new lines between
// them), as +1 numbers, without duplicates. Entries that aren't a US number are
// counted so the status check can point them out.
export function ownerPhones(env) {
  const raw = String(env.OWNER_PHONES || env.OWNER_PHONE || '')
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const valid = [...new Set(raw.map(normalizePhone).filter(Boolean))];
  return { valid, invalid: raw.filter((p) => !normalizePhone(p)).length };
}

/**
 * GET /api/reserve: can table requests be texted right now? Says which provider
 * and how many owner phones are set, and names any missing variable, but never
 * shows a key or a phone number. Sends nothing.
 */
export function smsStatus(env) {
  const plivoAny = env.PLIVO_AUTH_ID || env.PLIVO_AUTH_TOKEN || env.PLIVO_FROM || env.PLIVO_POWERPACK_UUID;
  const twilioAny = env.TWILIO_ACCOUNT_SID || env.TWILIO_AUTH_TOKEN || env.TWILIO_FROM || env.TWILIO_MESSAGING_SERVICE_SID;
  const sender = smsSender(env);
  const missing = [];
  let provider;
  if (sender) {
    provider = sender === sendPlivoSms ? 'plivo' : 'twilio';
  } else if (plivoAny || !twilioAny) {
    provider = 'plivo';
    if (!env.PLIVO_AUTH_ID) missing.push('PLIVO_AUTH_ID');
    if (!env.PLIVO_AUTH_TOKEN) missing.push('PLIVO_AUTH_TOKEN');
    if (!env.PLIVO_FROM && !env.PLIVO_POWERPACK_UUID) missing.push('PLIVO_FROM');
  } else {
    provider = 'twilio';
    if (!env.TWILIO_ACCOUNT_SID) missing.push('TWILIO_ACCOUNT_SID');
    if (!env.TWILIO_AUTH_TOKEN) missing.push('TWILIO_AUTH_TOKEN');
    if (!env.TWILIO_FROM && !env.TWILIO_MESSAGING_SERVICE_SID) missing.push('TWILIO_FROM');
  }
  const phones = ownerPhones(env);
  if (!phones.valid.length) missing.push('OWNER_PHONES');
  const from = provider === 'plivo' ? env.PLIVO_FROM : env.TWILIO_FROM;
  const problems = [];
  if (phones.invalid) problems.push(`${phones.invalid} OWNER_PHONES entr${phones.invalid === 1 ? 'y is' : 'ies are'} not a 10-digit US number`);
  if (from && !normalizePhone(from)) problems.push(`${provider === 'plivo' ? 'PLIVO_FROM' : 'TWILIO_FROM'} is not a 10-digit US number`);
  const dryRun = env.SMS_DRY_RUN === '1';
  return {
    ready: Boolean(sender) && missing.length === 0 && problems.length === 0 && !dryRun,
    provider: plivoAny || twilioAny ? provider : null,
    ownerPhones: phones.valid.length,
    dryRun,
    missing,
    problems,
  };
}

export function smsStatusResponse(env) {
  return new Response(JSON.stringify(smsStatus(env)), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}

// Give up on the SMS provider after this long rather than leave the guest waiting.
const SEND_TIMEOUT_MS = 10000;

// Which provider sends the texts, or null if neither is fully set up.
export function smsSender(env) {
  if (env.PLIVO_AUTH_ID && env.PLIVO_AUTH_TOKEN && (env.PLIVO_FROM || env.PLIVO_POWERPACK_UUID)) return sendPlivoSms;
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && (env.TWILIO_FROM || env.TWILIO_MESSAGING_SERVICE_SID)) return sendTwilioSms;
  return null;
}

// Plivo Message API: POST /v1/Account/{auth_id}/Message/ with a JSON body.
export async function sendPlivoSms(fetchImpl, env, to, text) {
  const message = { dst: to, text };
  if (env.PLIVO_POWERPACK_UUID) message.powerpack_uuid = env.PLIVO_POWERPACK_UUID;
  else message.src = normalizePhone(env.PLIVO_FROM) || env.PLIVO_FROM;

  const res = await fetchImpl(`https://api.plivo.com/v1/Account/${encodeURIComponent(env.PLIVO_AUTH_ID)}/Message/`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${btoa(`${env.PLIVO_AUTH_ID}:${env.PLIVO_AUTH_TOKEN}`)}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Plivo ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

export async function sendTwilioSms(fetchImpl, env, to, body) {
  const params = new URLSearchParams({ To: to, Body: body });
  if (env.TWILIO_MESSAGING_SERVICE_SID) params.set('MessagingServiceSid', env.TWILIO_MESSAGING_SERVICE_SID);
  else params.set('From', normalizePhone(env.TWILIO_FROM) || env.TWILIO_FROM);

  const res = await fetchImpl(
    `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
    {
      method: 'POST',
      headers: {
        authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: params,
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    },
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Twilio ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

async function verifyTurnstile(fetchImpl, secret, token, request) {
  if (!token) return false;
  const form = new URLSearchParams({ secret, response: String(token) });
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) form.set('remoteip', ip);
  try {
    const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = await res.json();
    return Boolean(data.success);
  } catch {
    return false;
  }
}
