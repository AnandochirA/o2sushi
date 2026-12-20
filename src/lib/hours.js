// Opening-hours logic. Pure functions, no DOM: used at build time (schema, hours
// tables), in the browser (live "open now" pill) and in the reservation function
// (to reject requests outside opening hours).
//
// All times are wall-clock times in the restaurant's time zone, never the
// visitor's. A slot whose close is earlier than (or equal to) its open runs past
// midnight into the next day.

export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export const fromMinutes = (mins) => {
  const m = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** "08:00" -> "8 AM", "15:30" -> "3:30 PM", "00:00" -> "Midnight", "12:00" -> "Noon" */
export function formatTime(hhmm) {
  const mins = toMinutes(hhmm) % 1440;
  if (mins === 0) return 'Midnight';
  if (mins === 720) return 'Noon';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`;
}

/** Wall-clock parts of `date` in `timeZone`. */
export function zonedParts(date, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const ymd = `${p.year}-${p.month}-${p.day}`;
  return {
    ymd,
    dow: DAY_SHORT.indexOf(p.weekday),
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** Add `n` days to a YYYY-MM-DD string (calendar arithmetic, no time zone). */
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function dowOf(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Slots for a calendar date: special-date override first, then the weekly pattern. */
export function slotsFor(hours, ymd) {
  const special = (hours.special || []).find((s) => s.date === ymd);
  if (special) return { slots: special.closed ? [] : special.slots || [], special };
  return { slots: hours.weekly[DAY_KEYS[dowOf(ymd)]] || [], special: null };
}

const crosses = (slot) => toMinutes(slot.close) <= toMinutes(slot.open);

/**
 * Live status at `now`.
 * Returns { open, closingSoon, label, detail, closesAt?, opensAt?, note? }
 */
export function getStatus(hours, timeZone, now = new Date(), { soonMinutes = 30 } = {}) {
  const { ymd, minutes } = zonedParts(now, timeZone);

  // 1. Still inside a slot that started yesterday and runs past midnight?
  const yesterday = slotsFor(hours, addDays(ymd, -1)).slots;
  for (const s of yesterday) {
    if (crosses(s) && minutes < toMinutes(s.close)) {
      return openResult(s.close, toMinutes(s.close) - minutes, soonMinutes);
    }
  }

  // 2. Inside one of today's slots?
  const today = slotsFor(hours, ymd);
  for (const s of today.slots) {
    const o = toMinutes(s.open);
    const c = toMinutes(s.close);
    if (minutes >= o && (crosses(s) || minutes < c)) {
      const left = crosses(s) ? 1440 - minutes + c : c - minutes;
      return openResult(s.close, left, soonMinutes);
    }
  }

  // 3. Closed: find the next opening within two weeks.
  const next = nextOpening(hours, ymd, minutes);
  const note = today.special?.note;
  if (!next) {
    return { open: false, closingSoon: false, label: 'Closed', detail: note || '', note };
  }
  let when;
  if (next.dayOffset === 0) when = `opens ${formatTime(next.open)}`;
  else if (next.dayOffset === 1) when = `opens tomorrow ${formatTime(next.open)}`;
  else if (next.dayOffset < 7) when = `opens ${DAY_LONG[dowOf(next.ymd)]} ${formatTime(next.open)}`;
  else when = `opens ${next.ymd}`;
  return {
    open: false,
    closingSoon: false,
    label: today.special?.closed ? `Closed today` : 'Closed',
    detail: when,
    opensAt: next,
    note,
  };
}

function openResult(close, minutesLeft, soonMinutes) {
  const closingSoon = minutesLeft <= soonMinutes;
  return {
    open: true,
    closingSoon,
    label: closingSoon ? 'Closing soon' : 'Open now',
    detail: `until ${formatTime(close)}`,
    closesAt: close,
  };
}

export function nextOpening(hours, ymd, minutes, horizonDays = 14) {
  for (let i = 0; i <= horizonDays; i++) {
    const day = addDays(ymd, i);
    const slots = [...slotsFor(hours, day).slots].sort((a, b) => toMinutes(a.open) - toMinutes(b.open));
    for (const s of slots) {
      if (i > 0 || toMinutes(s.open) > minutes) return { ymd: day, dayOffset: i, open: s.open };
    }
  }
  return null;
}

/**
 * Bookable start times for a date: every `step` minutes from open until
 * `lastSeating` minutes before close. Times that are already past (plus a lead
 * time) are dropped when the date is today.
 */
export function bookableTimes(hours, timeZone, ymd, opts = {}) {
  const { step = 15, lastSeating = 45, minLead = 60, now = new Date() } = opts;
  const here = zonedParts(now, timeZone);
  const times = [];
  for (const s of slotsFor(hours, ymd).slots) {
    const o = toMinutes(s.open);
    let c = toMinutes(s.close);
    if (c <= o) c += 1440;
    for (let t = o; t <= c - lastSeating; t += step) {
      if (t >= 1440) break; // a booking belongs to the date it starts on
      if (ymd === here.ymd && t < here.minutes + minLead) continue;
      if (ymd < here.ymd) continue;
      times.push(fromMinutes(t));
    }
  }
  return times;
}

/**
 * Group the weekly pattern into display rows: consecutive days with identical
 * hours collapse ("Mon – Fri  8 AM – 3 PM"). Week starts Monday.
 */
export function hoursRows(hours) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const text = (slots) =>
    slots.length ? slots.map((s) => `${formatTime(s.open)} – ${formatTime(s.close)}`).join(', ') : 'Closed';
  const rows = [];
  for (const d of order) {
    const t = text(hours.weekly[DAY_KEYS[d]] || []);
    const last = rows[rows.length - 1];
    if (last && last.text === t) last.days.push(d);
    else rows.push({ days: [d], text: t });
  }
  return rows.map((r) => ({
    days: r.days,
    label:
      r.days.length === 7
        ? 'Every day'
        : r.days.length === 1
          ? DAY_LONG[r.days[0]]
          : `${DAY_SHORT[r.days[0]]} – ${DAY_SHORT[r.days[r.days.length - 1]]}`,
    text: r.text,
  }));
}

/** schema.org OpeningHoursSpecification entries. */
export function openingHoursSpec(hours) {
  const out = [];
  DAY_KEYS.forEach((k, i) => {
    for (const s of hours.weekly[k] || []) {
      out.push({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: `https://schema.org/${DAY_LONG[i]}`,
        opens: s.open,
        closes: s.close,
      });
    }
  });
  for (const sp of hours.special || []) {
    const base = { '@type': 'OpeningHoursSpecification', validFrom: sp.date, validThrough: sp.date };
    if (sp.closed) out.push({ ...base, opens: '00:00', closes: '00:00' });
    else for (const s of sp.slots || []) out.push({ ...base, opens: s.open, closes: s.close });
  }
  return out;
}

export { DAY_SHORT, DAY_LONG };

/** "Wednesday to Friday" for a run of three or more days, else "Monday, Wednesday". */
export function dayRangeText(keys, sep = ' to ') {
  const idx = keys.map((k) => DAY_KEYS.indexOf(k));
  // Runs may wrap past the end of the week (Wednesday to Sunday when Sunday is day 0).
  const contiguous = idx.every((d, i) => i === 0 || d === (idx[i - 1] + 1) % 7);
  return contiguous && idx.length > 2
    ? `${DAY_LONG[idx[0]]}${sep}${DAY_LONG[idx[idx.length - 1]]}`
    : idx.map((d) => DAY_LONG[d]).join(idx.length === 2 ? ' and ' : ', ');
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const md = (ymd) => [MONTH_SHORT[Number(ymd.slice(5, 7)) - 1], Number(ymd.slice(8, 10))];

/** "Dec 25", "Dec 23–25", "Dec 31 – Jan 2". */
export function dateRangeText(from, to) {
  const [m1, d1] = md(from);
  const [m2, d2] = md(to);
  if (from === to) return `${m1} ${d1}`;
  return m1 === m2 ? `${m1} ${d1}–${d2}` : `${m1} ${d1} – ${m2} ${d2}`;
}

/**
 * Closed special dates, back-to-back days that share a note merged into one
 * run, keeping the runs that haven't ended by `todayYmd`:
 * [{ from, to, note, text: 'Closed Dec 23–25 for Christmas', back: 'Back Saturday, Dec 26 at 5 PM' }]
 */
export function upcomingClosures(hours, todayYmd) {
  const days = (hours.special || []).filter((s) => s.closed).sort((a, b) => a.date.localeCompare(b.date));
  const runs = [];
  for (const s of days) {
    const last = runs.at(-1);
    if (last && addDays(last.to, 1) === s.date && last.note === (s.note || '')) last.to = s.date;
    else runs.push({ from: s.date, to: s.date, note: s.note || '' });
  }
  return runs.filter((r) => r.to >= todayYmd).map((r) => {
    const next = nextOpening(hours, r.to, 1440);
    const [m, d] = next ? md(next.ymd) : [];
    return {
      ...r,
      text: `Closed ${dateRangeText(r.from, r.to)}${r.note ? ` for ${r.note}` : ''}`,
      back: next ? `Back ${DAY_LONG[dowOf(next.ymd)]}, ${m} ${d} at ${formatTime(next.open)}` : '',
    };
  });
}
