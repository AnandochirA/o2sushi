// Rebuilds public/fonts/jp.woff2: Shippori Mincho (SIL Open Font License),
// cut down to exactly the Japanese characters used anywhere in src/.
// Run after adding or changing Japanese text:  node scripts/subset-jp.mjs
// Uses the Google Fonts API's `text=` option, then the file is self-hosted,
// so visitors never contact Google.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CJK = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/gu;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (['.astro', '.json', '.js', '.ts', '.css'].includes(extname(p))) out.push(p);
  }
  return out;
}

const chars = new Set();
for (const file of walk(join(ROOT, 'src'))) for (const c of readFileSync(file, 'utf8').match(CJK) || []) chars.add(c);
const text = [...chars].sort().join('');
console.log(`${chars.size} characters: ${text}`);

const css = await (
  await fetch(`https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@600;800&text=${encodeURIComponent(text)}`, {
    // A modern browser user agent, so the API answers with WOFF2.
    headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' },
  })
).text();
const faces = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?src:\s*url\(([^)]+)\)/g)].map((m) => ({ weight: m[1], url: m[2] }));
if (!faces.length) throw new Error(`No font files in the response:\n${css}`);
for (const f of faces) {
  const buf = Buffer.from(await (await fetch(f.url)).arrayBuffer());
  const out = join(ROOT, 'public/fonts', f.weight === '800' ? 'jp-800.woff2' : 'jp.woff2');
  writeFileSync(out, buf);
  console.log(`wrote ${out} (${(buf.length / 1024).toFixed(1)} KB)`);
}
