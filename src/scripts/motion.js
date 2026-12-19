// Motion system. Everything is declared in markup with data attributes, so pages
// never hand-write animation code:
//
//   data-split="lines|words"      heading slides up line by line from behind a mask
//   data-reveal="up|fade|scale|image|wipe|line"
//                                 image: rises from below; wipe: uncovered left to right
//                                 like a sliding door; line: a hairline that draws in
//   data-stagger                  children of this element reveal one after another
//   data-parallax="0.15"          moves at a different speed while scrolling (fraction of height)
//   data-scrub-words              paragraph lights up word by word as you scroll
//                                 (mark it aria-hidden and put an .sr-only copy beside it)
//   data-hscroll                  pinned horizontal scroll (track = [data-hscroll-track])
//   data-magnetic                 button leans toward the pointer (fine pointers only)
//   data-hover-reveal             menu list shows a photo that follows the pointer
//   data-count="12"               number counts up when it enters the viewport
//   data-delay="0.2"              extra delay in seconds for any reveal
//
// Rules: only transform / opacity / clip-path are animated;
// reduced-motion visitors get content immediately with no smooth scroll,
// parallax or pinning; content is visible if this file never loads (html.js is
// removed by a watchdog in the head).

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
export const EASE = 'expo.out'; // matches --ease-out in global.css
export let lenis = null;

gsap.defaults({ ease: EASE, duration: 1 });

const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const delayOf = (el) => Number(el.dataset.delay || 0);

/* ------------------------------------------------------------------ scroll */

function initSmoothScroll() {
  if (reduceMotion) return;
  lenis = new Lenis({
    lerp: 0.11,
    // #links land below the header: Lenis applies the page's scroll-padding-top.
    anchors: true,
    stopInertiaOnNavigate: true,
    // Let native scrolling handle things that scroll on their own.
    prevent: (node) => node.closest?.('[data-lenis-prevent], dialog, .menu-overlay') !== null,
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  window.__lenis = lenis;
}

/* ----------------------------------------------------------------- reveals */

// Every reveal is wrapped in a paused timeline with its delay expressed as empty
// space at the start, so delays behave the same whether a scroll trigger or the
// hero intro starts it.
function schedule(el, anim, start = 'top 88%') {
  el._st?.kill();
  const tl = gsap.timeline({ paused: true });
  tl.add(anim, delayOf(el));
  if (el.hasAttribute('data-immediate')) {
    el._reveal = tl;
    if (el._played) tl.play();
  } else {
    el._st = ScrollTrigger.create({ trigger: el, start, once: true, onEnter: () => tl.play() });
  }
  return tl;
}

function splitOne(el) {
  const words = el.dataset.split === 'words';
  // Headings can carry an aria-label; a plain paragraph can't, so it gets a
  // screen-reader copy beside it and the split version is hidden instead.
  const heading = /^H[1-6]$/.test(el.tagName);
  if (!heading) {
    const copy = document.createElement(el.tagName === 'P' ? 'p' : 'span');
    copy.className = 'sr-only';
    copy.textContent = el.textContent.replace(/\s+/g, ' ').trim();
    el.before(copy);
  }
  SplitText.create(el, {
    type: words ? 'words,lines' : 'lines',
    mask: words ? 'words' : 'lines',
    linesClass: 'split-line',
    wordsClass: 'split-word',
    autoSplit: true,
    aria: heading ? 'auto' : 'hidden',
    onSplit(self) {
      el.classList.add('is-split');
      const anim = gsap.from(words ? self.words : self.lines, {
        yPercent: 115,
        rotate: words ? 0 : 2.5,
        duration: 1.3,
        stagger: words ? 0.04 : 0.1,
      });
      // Returning the timeline lets SplitText carry its progress over when it re-splits on resize.
      return schedule(el, anim);
    },
  });
}

const REVEALS = {
  up: (el) => gsap.from(el, { y: 48, autoAlpha: 0, duration: 1.2 }),
  fade: (el) => gsap.from(el, { autoAlpha: 0, duration: 1.4, ease: 'power2.out' }),
  scale: (el) => gsap.from(el, { scale: 0.92, autoAlpha: 0, duration: 1.3 }),
  image: (el) => {
    const media = el.querySelector('img, video');
    const tl = gsap.timeline();
    tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut' });
    if (media) tl.from(media, { scale: 1.25, duration: 2, ease: EASE }, 0);
    return tl;
  },
  wipe: (el) => {
    const media = el.querySelector('img, video');
    const tl = gsap.timeline();
    tl.fromTo(el, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut' });
    if (media) tl.from(media, { scale: 1.2, xPercent: -4, duration: 2, ease: EASE }, 0);
    return tl;
  },
  line: (el) => gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'expo.inOut' }),
};

function revealOne(el) {
  const make = REVEALS[el.dataset.reveal] || REVEALS.up;
  schedule(el, make(el), 'top 90%');
}

function staggerOne(group) {
  const anim = gsap.from([...group.children], {
    y: 40,
    autoAlpha: 0,
    duration: 1.1,
    stagger: Number(group.dataset.stagger) || 0.08,
  });
  schedule(group, anim);
}

// Splitting text and building reveals measures layout, which adds up on a long
// page like the menu. Whatever is on or near the first screen (and anything the
// hero intro plays) is set up straight away; the rest is done in small slices
// between frames so a phone stays responsive to taps while the page loads.
// Waiting elements carry [data-motion-pending], which keeps them hidden.
function initRevealsAndSplits() {
  const jobs = [
    ...$$('[data-split]').map((el) => [el, splitOne]),
    ...$$('[data-reveal]').map((el) => [el, revealOne]),
    ...$$('[data-stagger]').map((el) => [el, staggerOne]),
  ];
  const fold = window.innerHeight * 1.3;
  // Read every position first, before any split changes the layout.
  const tops = jobs.map(([el]) => el.getBoundingClientRect().top);
  const later = [];
  jobs.forEach((job, i) => {
    if (job[0].hasAttribute('data-immediate') || tops[i] < fold) job[1](job[0]);
    else { job[0].setAttribute('data-motion-pending', ''); later.push(job); }
  });
  if (!later.length) return;
  const slice = () => {
    const until = performance.now() + 12;
    while (later.length && performance.now() < until) {
      const [el, fn] = later.shift();
      try { fn(el); } finally { el.removeAttribute('data-motion-pending'); }
    }
    if (later.length) setTimeout(slice, 0);
    else ScrollTrigger.refresh();
  };
  setTimeout(slice, 0);
}

/** Starts every [data-immediate] reveal inside `root`, `baseDelay` seconds from now (hero intro). */
export function playImmediate(root = document, baseDelay = 0) {
  for (const el of $$('[data-immediate]', root)) {
    gsap.delayedCall(baseDelay, () => {
      el._played = true;
      el._reveal?.play();
    });
  }
}

/* --------------------------------------------------------- scroll effects */

function initParallax() {
  for (const el of $$('[data-parallax]')) {
    const amount = Number(el.dataset.parallax) || 0.15;
    gsap.fromTo(
      el,
      { yPercent: -amount * 50 },
      {
        yPercent: amount * 50,
        ease: 'none',
        scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  }
}

function initScrubWords() {
  for (const el of $$('[data-scrub-words]')) {
    SplitText.create(el, {
      type: 'words',
      wordsClass: 'scrub-word',
      autoSplit: true,
      // The element is aria-hidden and the page carries a screen-reader copy:
      // aria-label isn't allowed on a plain paragraph.
      aria: 'none',
      onSplit(self) {
        // 0.5 keeps the not-yet-read words above 3:1 on washi (WCAG large text).
        // The small rise keeps the read-along feel without fading words out.
        return gsap.fromTo(
          self.words,
          { opacity: 0.5, yPercent: 14 },
          {
            opacity: 1,
            yPercent: 0,
            ease: 'none',
            stagger: 0.1,
            scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: 0.4 },
          },
        );
      },
    });
  }
}

function initHorizontal() {
  const mm = gsap.matchMedia();
  for (const section of $$('[data-hscroll]')) {
    const track = section.querySelector('[data-hscroll-track]');
    if (!track) continue;
    // Pinned horizontal scroll on wide screens; native swipe carousel on phones (CSS).
    mm.add('(min-width: 900px)', () => {
      const distance = () => track.scrollWidth - window.innerWidth;
      const tween = gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
        },
      });
      // Cards inside drift slightly for depth.
      $$('[data-hscroll-drift]', track).forEach((card) => {
        gsap.fromTo(card, { yPercent: 6 }, {
          yPercent: -6,
          ease: 'none',
          scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
        });
      });
      const bar = section.querySelector('[data-hscroll-progress]');
      if (bar) gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: section, start: 'top top', end: () => `+=${distance()}`, scrub: true } });
    });
  }
}

function initCounters() {
  for (const el of $$('[data-count]')) {
    const to = Number(el.dataset.count);
    const decimals = (el.dataset.count.split('.')[1] || '').length;
    const obj = { v: 0 };
    gsap.to(obj, {
      v: to,
      duration: 2,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      onUpdate: () => (el.textContent = obj.v.toFixed(decimals)),
    });
  }
}

/* ------------------------------------------------------- pointer effects */

function initMagnetic() {
  if (!finePointer) return;
  for (const el of $$('[data-magnetic]')) {
    const strength = Number(el.dataset.magnetic) || 0.35;
    const inner = el.querySelector('[data-magnetic-inner]');
    const xTo = gsap.quickTo(el, 'x', { duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    const ixTo = inner && gsap.quickTo(inner, 'x', { duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    const iyTo = inner && gsap.quickTo(inner, 'y', { duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      xTo(dx * strength);
      yTo(dy * strength);
      ixTo?.(dx * strength * 0.4);
      iyTo?.(dy * strength * 0.4);
    });
    el.addEventListener('pointerleave', () => {
      xTo(0); yTo(0); ixTo?.(0); iyTo?.(0);
    });
  }
}

/** Image that follows the pointer over a list (menu preview). */
function initHoverReveal() {
  if (!finePointer) return;
  for (const list of $$('[data-hover-reveal]')) {
    const frame = list.querySelector('[data-hover-frame]');
    if (!frame) continue;
    const imgs = $$('img', frame);
    const xTo = gsap.quickTo(frame, 'x', { duration: 0.7, ease: 'power3' });
    const yTo = gsap.quickTo(frame, 'y', { duration: 0.7, ease: 'power3' });
    const rTo = gsap.quickTo(frame, 'rotate', { duration: 0.9, ease: 'power3' });
    let lastX = 0;
    list.addEventListener('pointermove', (e) => {
      const r = list.getBoundingClientRect();
      xTo(e.clientX - r.left);
      yTo(e.clientY - r.top);
      rTo(gsap.utils.clamp(-12, 12, (e.clientX - lastX) * 0.6));
      lastX = e.clientX;
    });
    list.addEventListener('pointerleave', () => {
      gsap.to(frame, { autoAlpha: 0, scale: 0.6, duration: 0.5, ease: 'power3.out' });
    });
    // data-hover-item="3" points an item at a specific image; empty means "the
    // image with my position". data-hover-reveal="sparse": only some items
    // have pictures, so leaving an item hides the frame.
    const sparse = list.dataset.hoverReveal === 'sparse';
    const hide = () => gsap.to(frame, { autoAlpha: 0, scale: 0.6, duration: 0.5, ease: 'power3.out' });
    $$('[data-hover-item]', list).forEach((item, i) => {
      const k = item.dataset.hoverItem ? Number(item.dataset.hoverItem) : i;
      item.addEventListener('pointerenter', () => {
        gsap.to(frame, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'expo.out' });
        imgs.forEach((img, j) => gsap.to(img, { autoAlpha: j === k ? 1 : 0, scale: j === k ? 1 : 1.15, duration: 0.6 }));
      });
      if (sparse) item.addEventListener('pointerleave', hide);
    });
  }
}

/* ------------------------------------------------------------------ header */

function initHeader() {
  const header = document.querySelector('[data-header]');
  if (!header) return;
  let last = 0;
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      header.classList.toggle('is-scrolled', y > 40);
      if (document.documentElement.classList.contains('menu-open')) return;
      const hidden = y > 320 && y > last;
      header.classList.toggle('is-hidden', hidden);
      last = y;
    },
  });
  // A page can open part-way down (a #section link, a reload, the back button):
  // give the header its solid look straight away instead of on the first scroll.
  last = window.scrollY;
  header.classList.toggle('is-scrolled', last > 40);
}

/* ------------------------------------------------------------------- init */

export function initMotion() {
  initSmoothScroll();
  initHeader();
  if (!reduceMotion) {
    initRevealsAndSplits();
    initParallax();
    initScrubWords();
    initHorizontal();
    initCounters();
    initHoverReveal();
  }
  initMagnetic();
  document.documentElement.classList.add('motion-ready');
  // Images and fonts change layout after load; recompute trigger positions.
  window.addEventListener('load', () => ScrollTrigger.refresh());
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
}

export { gsap, ScrollTrigger, SplitText };
