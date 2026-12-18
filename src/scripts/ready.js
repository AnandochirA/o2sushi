/** Run `fn` once the site-wide motion system has initialised. */
export function onReady(fn) {
  if (window.__o2sReady) fn();
  else document.addEventListener('o2s:ready', fn, { once: true });
}
