import { initMotion, lenis, playImmediate } from './motion.js';
import { initOpenStatus, initMenuOverlay, initActionBar, initMarquees, initTouchPrefetch } from './ui.js';

initOpenStatus();
initActionBar();
initMarquees();
initTouchPrefetch();
initMotion();
initMenuOverlay({ lenis });

// Inner pages: start their opening reveals straight away. The home page has its
// own intro choreography ([data-hero]) and starts them itself.
if (!document.querySelector('[data-hero]')) playImmediate(document, 0.12);

// Page scripts wait for this before choreographing their own sections.
window.__o2sReady = true;
document.dispatchEvent(new CustomEvent('o2s:ready'));
