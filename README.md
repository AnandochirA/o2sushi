# O2 Sushi website

Static site for O2 Sushi, 977 San Pablo Ave, Albany. Built with Astro, GSAP and Lenis, on the same building blocks as the O2 Eatery site, with its own evening, Japanese-restaurant look. One small serverless function texts table requests to the owner's phone (through Plivo).

| Page | What it does |
|---|---|
| `/` | Home: noren-curtain intro, hero, the family story, signature rolls, hanging menu tags, kitchen dishes, sake, quick booking and ordering, guest reviews (once there are real ones), visit, O2 Eatery |
| `/menu/` | Full menu from `src/data/menu.json`, sticky section tabs, dish photos on hover (thumbnails on phones) |
| `/reserve/` | Table requests for Wednesday to Friday → SMS to the owner. Saturdays and Sundays are walk-in. Works without JavaScript too |
| `/order/` | DoorDash delivery and pickup |
| `/visit/` | Address, map links, live open/closed status, hours, good-to-know notes |
| `/contact/` | No form: an Instagram message (and Facebook, once added), the phone, and booking |
| `/privacy/` | Privacy and accessibility statement |

`/reservations`, `/book` and `/hours` redirect to the right pages (`vercel.json`).

## Run it

```bash
npm install
npm run dev      # http://localhost:4321
npm test         # opening hours + reservation tests
npm run build    # output in dist/
```

## Change the content

- **`src/data/site.json`**: address, hours, phone, links (DoorDash, Instagram and its message link, Facebook, maps, Google reviews), reservation rules (which days, party size, time slots, notice), and the O2 Eatery block. The "Open now" pill, schema.org data, booking times and the day ranges written across the site ("Wednesday to Sunday", "Wednesday to Friday") all read from here.
- **`src/data/menu.json`**: the menu, typed from the printed menu (December 2026). A dish can point at a photo (`"photo": "rainbow"`, from `src/assets/photos/`). Drinks with two prices are glass / bottle: `"price": [13, 45]`.
- **`src/data/reviews.json`**: guest reviews for the home page, each `name`, `quote`, `source`. The section hides itself with fewer than 3. Only real reviews, word for word, with permission. It is empty for now.
- **Facebook**: put the page address in `links.facebook` and the Messenger link (`https://m.me/<page>`) in `links.facebookMessage`. The Contact card, footer link and schema.org entry appear on their own.
- **Google reviews**: `links.googleReviews` (the place link) and `links.googleWriteReview`.
- **Japanese text**: the Japanese labels use a cut-down copy of Shippori Mincho that holds only the characters the site uses. After adding or changing any Japanese text, run `node scripts/subset-jp.mjs` (it needs internet access) and commit the new `public/fonts/jp*.woff2`. Visitors never contact Google: the files are served from this site.

### Look and feel

- Colours and type live in `src/styles/global.css`. Night pine `#021714` / `#042e29` (from the paper menu), menu gold `#d7b45f`, washi paper `#efe7d5`, vermilion `#c2412a` for the hanko seal, and the O2 lime `#6fba03`. On top of those sit five food colours from the fish counter: salmon `#ff8a5b` (the main call to action), maguro `#ff5468`, tamago `#ffcf4a`, wasabi `#a6d14a` and gari `#ffb0b4`. They tag menu sections, rolls and prices, and pass AA as text on night and pine (not on washi).
- Fonts: Cormorant Garamond (headings), Inter Tight (text and buttons), Shippori Mincho (Japanese). All self-hosted, all SIL Open Font License.
- Logo (`src/components/Logo.astro`): the O2 mark shared with O2 Eatery, with SUSHI and JAPANESE RESTAURANT as set on the printed menu. SUSHI was traced from the menu artwork.
- Motion is driven by `data-*` attributes (`src/scripts/motion.js`) and turns off for visitors who ask for reduced motion.

### Photos

The dish photos are the owner's DoorDash listing shots, colour-graded for the site with `scripts/grade-photo.py` (white balance, gentle contrast, vibrance, vignette, sharpening):

```bash
pip install pillow numpy
python3 scripts/grade-photo.py original.jpg src/assets/photos/name.jpg
```

They still carry DoorDash's logo in a corner. If the owner can get the originals without it, grade those and drop them in under the same names.

## Deploy (Vercel)

1. In Vercel, **Add New → Project**, import `AnandochirA/o2sushi`. The framework (Astro), build command and output folder come from `vercel.json`; nothing to change.
2. Add the environment variables from the next section under **Settings → Environment Variables**, then redeploy.
3. Add the domain under **Settings → Domains**, and set **`SITE_URL`** to it (for example `https://o2sushi.com`). Canonical links, the sitemap, `robots.txt` and the share image all use it. Without it the site falls back to the Vercel production address.

Every push to `main` then deploys. `vercel.json` also sets the security and cache headers, and sends `noindex` on every `*.vercel.app` address so the preview copy stays out of Google.

`api/reserve.js` is the reservation function (Node.js runtime). The code behind it is `src/lib/reserve-handler.js`, which doesn't depend on Vercel.

## Table requests by text (SMS)

When a guest sends a request, the owner gets a text like this:

```
O2 Sushi: new table request
Fri Dec 18, 6:30 PM - party of 4
Jane Doe
(510) 555-0123
Note: window seat please
Text the guest to confirm.
```

The owner replies to the guest from their own phone to confirm. The guest sees "Request sent" only if at least one text actually went out. Otherwise they're asked to call.

The form offers Wednesday, Thursday and Friday only (`reservations.days`), seatings every 15 minutes from 5:00 to 8:15 PM, up to 60 days ahead and at least an hour ahead. Parties of 9 or more are asked to call.

Texts go through **Plivo** (or Twilio, if that's ever set up instead; Plivo wins if both are). O2 Eatery's Plivo account and number can be reused: the text starts with "O2 Sushi:" so the owner can tell them apart.

| Variable | Value |
|---|---|
| `PLIVO_AUTH_ID` | Auth ID from the Plivo console overview page |
| `PLIVO_AUTH_TOKEN` | Auth Token from the same page |
| `PLIVO_FROM` | the Plivo number, e.g. `+15105550000` (or set `PLIVO_POWERPACK_UUID` instead to send from a Powerpack) |
| `OWNER_PHONES` | who gets the texts, comma-separated: `+15105551234,+15105555678` |
| `SITE_URL` | the public address, e.g. `https://o2sushi.com` |
| `SMS_DRY_RUN` | optional: `1` logs the text instead of sending it (for testing) |
| `TURNSTILE_SECRET_KEY` | optional bot check; also put the site key in `site.json` → `reservations.turnstileSiteKey` |

US texting needs carrier registration with any provider (a verified toll-free number, or A2P 10DLC). A Plivo trial account can only text numbers verified in its console. Using Twilio instead: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` (or `TWILIO_MESSAGING_SERVICE_SID`) in place of the `PLIVO_*` variables.

The form is already protected by a hidden honeypot field, a minimum fill time and a same-origin check. Turnstile is only needed if spam gets through.

## Check before launch

- [ ] Domain: decide it, add it in Vercel and set `SITE_URL`. Then point the O2 Eatery site's O2 Sushi links at it (`sister.url` in its `site.json`).
- [ ] DoorDash (`links.doordash`): store 52541183, from the link the owner's side gave. Search lists it as "O2 Sushi, Albany", but it couldn't be opened from the build machine. Click it once, and the pickup link too.
- [ ] Instagram (`links.instagram`, `links.instagramMessage`): `@o2.sushi` is printed on the paper menu but couldn't be opened from here. Click it once.
- [x] Phone 510-918-1676: the same number as O2 Eatery, confirmed by the owner's side.
- [ ] Facebook page (`links.facebook`, `links.facebookMessage`): none found, so Facebook is hidden for now.
- [ ] Google listing: the address was Sumo Sushi before, and some map apps may still show that name. Once Google shows O2 Sushi, add `links.googleReviews` and `links.googleWriteReview`, and update Google Business Profile and Yelp.
- [ ] Reservation rules: party limit 8, 15-minute slots, last seating 45 minutes before close, at least 60 minutes' notice. Sensible defaults, not yet confirmed by the owner.
- [ ] Menu: the **O2 Special Roll** has no description (the printed menu repeats the Dragon roll's). Beer is printed "6 | 9" under a glass | bottle heading, and sake has no pour sizes.
- [ ] Reviews: none yet. Yelp has some, but they couldn't be read from here; add at least 3 real quotes, word for word, to show the section.
- [ ] Photos: they carry DoorDash's logo. Confirm the owner may use DoorDash's shoot photos on their own site, or get the originals.
- [ ] Map pin coordinates (`geo` in `site.json`, empty for now; maps use the address).
