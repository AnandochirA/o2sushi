// Site-wide interface behaviour: live open status, mobile menu, action bar,
// marquee pause controls, touch prefetch. No animation library needed.
import site from '../data/site.json';
import { prefetch } from 'astro:prefetch';
import { getStatus, zonedParts } from '../lib/hours.js';

const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ------------------------------------------------------- open status */
export function initOpenStatus() {
  const pills = $$('[data-open-status]');
  const todayRows = $$('[data-hours-day]');
  const closures = $$('[data-closure-until]');
  if (!pills.length && !todayRows.length && !closures.length) return;
  const update = () => {
    const s = getStatus(site.hours, site.timezone);
    const state = s.open ? (s.closingSoon ? 'soon' : 'open') : 'closed';
    const set = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
    for (const el of pills) {
      el.dataset.state = state;
      set(el.querySelector('.status__label'), s.label);
      set(el.querySelector('.status__detail'), s.detail);
    }
    const { dow, ymd } = zonedParts(new Date(), site.timezone);
    // Holiday notices: gone once their last day has passed.
    for (const el of closures) el.hidden = ymd > el.dataset.closureUntil;
    for (const row of todayRows) {
      const isToday = row.dataset.hoursDay.split(',').map(Number).includes(dow);
      row.classList.toggle('is-today', isToday);
      if (isToday) row.setAttribute('aria-current', 'date');
      else row.removeAttribute('aria-current');
    }
  };
  update();
  setInterval(update, 60_000);
}

/* -------------------------------------------------------- mobile menu */
export function initMenuOverlay({ lenis } = {}) {
  const toggle = document.querySelector('[data-menu-toggle]');
  const overlay = document.getElementById('site-menu');
  if (!toggle || !overlay) return;
  const root = document.documentElement;
  let lastFocus = null;

  const open = () => {
    lastFocus = document.activeElement;
    overlay.hidden = false;
    // Next frame, so the curtain transition runs from its closed state.
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('menu-open')));
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close menu');
    lenis?.stop();
    overlay.querySelector('a, button')?.focus({ preventScroll: true });
  };
  const close = (restoreFocus = true) => {
    root.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    lenis?.start();
    const done = () => { if (!root.classList.contains('menu-open')) overlay.hidden = true; };
    overlay.addEventListener('transitionend', done, { once: true });
    setTimeout(done, 900);
    if (restoreFocus) (lastFocus || toggle).focus({ preventScroll: true });
  };
  toggle.addEventListener('click', () => (root.classList.contains('menu-open') ? close() : open()));
  overlay.addEventListener('click', (e) => { if (e.target.closest('a')) close(false); });
  document.addEventListener('keydown', (e) => {
    if (!root.classList.contains('menu-open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {
      // Keep focus inside the open menu (and on the toggle that closes it).
      const items = [toggle, ...$$('a, button', overlay)];
      const i = items.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); items.at(-1).focus(); }
      else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    }
  });
  matchMedia('(min-width: 960px)').addEventListener('change', (m) => { if (m.matches && root.classList.contains('menu-open')) close(false); });
}

/* ------------------------------------------------- mobile action bar */
export function initActionBar() {
  const bar = document.querySelector('[data-actionbar]');
  if (!bar) return;
  const mq = matchMedia('(max-width: 959px)');
  const apply = () => {
    document.documentElement.style.setProperty('--actionbar-h', mq.matches ? `${bar.offsetHeight}px` : '0px');
  };
  apply();
  mq.addEventListener('change', apply);
  // Tucked away when it would get in the way: while the hero's own buttons or the
  // footer's are on screen (no doubled buttons), while scrolling down to read, and
  // while typing (the keyboard is up). Scrolling back up brings it back.
  const why = { hero: false, footer: false, down: false, typing: false };
  const update = () => bar.classList.toggle('is-tucked', Object.values(why).some(Boolean));
  if ('IntersectionObserver' in window) {
    const watch = (el, key, options) =>
      el && new IntersectionObserver(([e]) => { why[key] = e.isIntersecting; update(); }, options).observe(el);
    watch(document.querySelector('[data-hero-ctas]'), 'hero', { threshold: 0.2 });
    // The footer has the same buttons; it counts once it fills the lower third of the screen.
    watch(document.querySelector('[data-footer]'), 'footer', { rootMargin: '0px 0px -33% 0px' });
  }
  let lastY = scrollY;
  let travel = 0; // distance moved in the current direction
  addEventListener('scroll', () => {
    const y = scrollY;
    const d = y - lastY;
    lastY = y;
    if (y < 160) { travel = 0; if (why.down) { why.down = false; update(); } return; }
    travel = Math.sign(d) === Math.sign(travel) ? travel + d : d;
    // A little slack so small finger wobbles don't flick it in and out.
    if (travel > 40 && !why.down) { why.down = true; update(); }
    else if (travel < -40 && why.down) { why.down = false; update(); }
  }, { passive: true });
  const isField = (el) => el?.matches?.('input:not([type=radio]):not([type=checkbox]):not([type=button]):not([type=submit]), textarea, select');
  addEventListener('focusin', (e) => { if (isField(e.target)) { why.typing = true; update(); } });
  addEventListener('focusout', (e) => { if (isField(e.target)) { why.typing = false; update(); } });
}

/* ----------------------------------------------------- marquee pause */
export function initMarquees() {
  for (const btn of $$('[data-marquee-toggle]')) {
    const m = document.getElementById(btn.getAttribute('aria-controls'));
    btn.addEventListener('click', () => {
      const paused = m.toggleAttribute('data-paused');
      btn.setAttribute('aria-pressed', String(paused));
      btn.querySelector('.sr-only').textContent = paused ? 'Play scrolling text' : 'Pause scrolling text';
    });
  }
  // Off-screen marquees don't need to run.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('is-offscreen', !e.isIntersecting);
    });
    $$('.marquee').forEach((m) => io.observe(m));
  }
}

/* ------------------------------------------------- touch prefetch */
// Phones have no hover, so Astro's hover prefetch starts late there. Begin
// fetching a page the moment a finger lands on its link instead.
export function initTouchPrefetch() {
  addEventListener(
    'touchstart',
    (e) => {
      const a = e.target instanceof Element && e.target.closest('a[href]');
      if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return;
      if (a.pathname === location.pathname) return;
      prefetch(a.href);
    },
    { capture: true, passive: true },
  );
}
