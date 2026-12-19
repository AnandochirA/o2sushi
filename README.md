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
| `/privacy/` | Privacy and accessibility statement, including how texts are handled |
| `/terms/` | Terms of use, with the text-message terms that carrier verification checks |
| `/api/reserve` | the table-request function: POST sends the text, GET says whether texting is set up |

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

Texts go through **Plivo** (or Twilio, if that's ever set up instead; Plivo wins if both are), on the same Plivo account as O2 Eatery. The text starts with "O2 Sushi:" so the owner can tell the two apart. These are the settings; how to go live is below.

| Variable | Value |
|---|---|
| `PLIVO_AUTH_ID` | Auth ID from the Plivo console overview page |
| `PLIVO_AUTH_TOKEN` | Auth Token from the same page |
| `PLIVO_FROM` | the Plivo number, e.g. `+15105550000` (or set `PLIVO_POWERPACK_UUID` instead to send from a Powerpack) |
| `OWNER_PHONES` | who gets the texts, comma-separated: `+15105551234,+15105555678` |
| `SITE_URL` | the public address, e.g. `https://o2sushi.com` |
| `SMS_DRY_RUN` | optional: `1` logs the text instead of sending it (for testing) |
| `TURNSTILE_SECRET_KEY` | optional bot check; also put the site key in `site.json` → `reservations.turnstileSiteKey` |

Using Twilio instead: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` (or `TWILIO_MESSAGING_SERVICE_SID`) in place of the `PLIVO_*` variables.

The form is already protected by a hidden honeypot field, a minimum fill time and a same-origin check. Turnstile is only needed if spam gets through.

### Going live

The code is finished: texts start as soon as the account, the number and the settings below are in place. One Plivo account can serve both O2 sites.

1. **Plivo account.** Sign up at [console.plivo.com](https://console.plivo.com) and add credit. A trial account can only text numbers verified in its console.
2. **A verified number.** Buy a toll-free number in the Plivo console and submit it for **toll-free verification** (answers below). Carriers block texts from unverified numbers, so nothing arrives until it's approved; verification is free and can take from a few days to a few weeks. Verification describes one business and one website, so give each restaurant its own number. (A2P 10DLC registration is the other route; it has small one-off and monthly fees.)
3. **Vercel settings.** In the `o2sushi` project: Settings → Environment Variables, add the variables in the table above for Production, then redeploy (Deployments → the latest one → Redeploy). `OWNER_PHONES` must be a mobile that can receive texts: the restaurant line only works if it's a mobile.
4. **Check.** Open `/api/reserve` on the live site in a browser. It sends nothing and shows no keys or numbers:

   ```json
   {"ready":true,"provider":"plivo","ownerPhones":1,"dryRun":false,"missing":[],"problems":[]}
   ```

   If `ready` is `false`, `missing` names the variable to add and `problems` says what to fix (for example a number that isn't 10 digits).
5. **Real test.** Send a table request on the site named "Test" with the note "test, please ignore". The owner's phone should get the text within a minute. If the site says it went through but nothing arrives, open Messaging → Logs in the Plivo console: an undelivered or failed message there usually means verification isn't finished. Every send is also logged in Vercel (Logs) with its Plivo message ID.

#### Toll-free verification answers

The Terms page (`/terms/`) and the Privacy page (`/privacy/#sms`) carry the wording reviewers look for: what the texts are, who gets them, how often, "message and data rates may apply", STOP, a help contact, and that mobile numbers and consent are never shared for marketing.

| Field | What to enter |
|---|---|
| Business name, address, registration number (EIN), entity type, contact | the restaurant's legal details, exactly as registered |
| Website | the public address: `https://o2sushi.vercel.app` until a domain is connected |
| Terms & Conditions URL | the website address + `/terms/` |
| Privacy Policy URL | the website address + `/privacy/` |
| Use case | the option closest to booking or reservation notifications |
| Monthly volume | the lowest option |
| Opt-in type | the option closest to "the recipient entered their own number"; the description below explains it |

Use case description:

> O2 Sushi is a restaurant at 977 San Pablo Ave, Albany, CA. This number sends one kind of message: when a guest submits the table-request form (/reserve/) on our website, an automated text with the details goes to the restaurant owner's own mobile phone, so the owner can reply to the guest personally. Texts go only to phone numbers the owner has added to the website's settings. Nothing is sent to guests or the public from this number, and there is no marketing.

Opt-in description:

> The only recipients are the restaurant's owner and staff. The owner adds their own mobile number to the website's settings to receive these alerts and agrees to the terms at [website]/terms/#sms: one text per table request, message and data rates may apply, reply STOP to opt out, help at 510-918-1676. Guests are never added as recipients.

Sample message:

```
O2 Sushi: new table request
Fri Dec 18, 6:30 PM - party of 4
Jane Doe
(510) 555-0123
Note: window seat please
Text the guest to confirm.
```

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
