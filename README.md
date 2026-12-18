# O2 Eatery website

Static site built with Astro, GSAP and Lenis. One small serverless function texts table requests to the owner's phone (through Plivo).

| Page | What it does |
|---|---|
| `/` | Home: intro, hero plates, story, favorites, menu preview, guest reviews, order, quick booking, O2 Sushi, visit |
| `/menu/` | Full menu from `src/data/menu.json`, sticky section tabs, dish photos on hover |
| `/reserve/` | Weekday table requests → SMS to the owner. Works without JavaScript too |
| `/order/` | SpotOn pickup and DoorDash delivery |
| `/visit/` | Address, live open/closed status, hours, questions, O2 Sushi |
| `/contact/` | No form: sends people to an Instagram (and Facebook, once added) message, plus phone, booking and ordering shortcuts |
| `/privacy/` | Privacy and accessibility statement |

Old addresses (`/lunch-menu`, `/dinner-menu`, `/about`, `/reservations`) redirect to the new pages (`public/_redirects`). `/contact/` is a real page again.

## Run it

```bash
npm install
npm run dev      # http://localhost:4321
npm test         # opening hours + reservation tests
npm run build    # output in dist/
```

## Change the content

- **`src/data/site.json`**: hours, special closures, phone, links (SpotOn, DoorDash, Instagram and its message link, Facebook, Google reviews), reservation rules (which days, party size, time slots), the O2 Sushi block, and an optional announcement. The "Open now" pill, schema.org data, booking times and FAQ answers all read from here.
- **`src/data/reviews.json`**: guest reviews shown on the home page. Each one is `name`, `quote`, `source`. The section hides itself if there are fewer than 3. Only use real reviews, word for word, with permission.
- **Facebook**: put the page address in `links.facebook` (and the Messenger link, `https://m.me/<page>`, in `links.facebookMessage`). The Facebook card on the Contact page, the footer link and the schema.org `sameAs` entry appear on their own once it's set.
- **Google reviews**: `links.googleReviews` is where "See us on Google" goes (falls back to the map link). Set `links.googleWriteReview` to also show a "Leave a review" button.
- **`src/data/menu.json`**: the menu. A dish can point at a photo (`"photo": "latte"`, from `src/assets/photos/`) or a round plate cut-out (`"plate": "benny"`, from `src/assets/plates/`).

The menu is a **draft** typed from the menu image on the current site (October 2025). Replace it with the food and drink PDFs.

## Deploy (Cloudflare Pages)

1. Push this folder to a Git repository and create a Cloudflare Pages project from it.
2. Build command `npm run build`, output directory `dist`. Cloudflare picks up `functions/` automatically (that's `/api/reserve`).
3. Add the environment variables below, then point `o2eatery.com` at the project.

Cloudflare Pages' free plan allows commercial sites. To test the function locally: `npm run build && npx wrangler pages dev dist`.

## Deploy (Vercel)

Vercel works too, with no extra setup in the dashboard:

- `vercel.json` sets the build (`npm run build` → `dist/`), the old-site redirects and the response headers (the Vercel copies of `public/_redirects` and `public/_headers`, which only Cloudflare reads; change both if you change one). It also sends `noindex` on `*.vercel.app` addresses so the preview doesn't compete with the real site in Google.
- `api/reserve.js` is the reservation function on Vercel (Edge runtime). It uses the same code and the same environment variables as the Cloudflare one (see the next section): add them under Settings → Environment Variables, then redeploy.

```bash
npx vercel deploy --prod
```

## Table requests by text (SMS)

When a guest sends a request, the owner gets a text like this:

```
O2 Eatery: new table request
Fri Dec 18, 10:30 AM - party of 4
Jane Doe
(510) 555-0123
Note: high chair please
Text the guest to confirm.
```

She replies to the guest from her own phone to confirm. The guest sees "Request sent" only if at least one text actually went out. Otherwise they're asked to call.

Texts go through **Plivo** (or Twilio, if that's ever set up instead; Plivo wins if both are). Setup:

1. In the [Plivo console](https://console.plivo.com), get a phone number that can send SMS. US texting needs carrier registration, whichever provider you use: verify a **toll-free number** (simplest for one business) or register for **A2P 10DLC**. Allow a few days for approval. A Plivo trial account can only text numbers you've verified in the console.
2. In the hosting project settings (Vercel: Settings → Environment Variables; Cloudflare Pages: Settings → Variables, encrypted), add these, then redeploy:

| Variable | Value |
|---|---|
| `PLIVO_AUTH_ID` | Auth ID from the Plivo console overview page |
| `PLIVO_AUTH_TOKEN` | Auth Token from the same page |
| `PLIVO_FROM` | the Plivo number, e.g. `+15105550000` (or set `PLIVO_POWERPACK_UUID` instead to send from a Powerpack) |
| `OWNER_PHONES` | who gets the texts, comma-separated: `+15105551234,+15105555678` |
| `SMS_DRY_RUN` | optional: `1` logs the text instead of sending it (for testing) |
| `TURNSTILE_SECRET_KEY` | optional bot check; also put the site key in `site.json` → `reservations.turnstileSiteKey` |

Using Twilio instead: set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` (or `TWILIO_MESSAGING_SERVICE_SID`) in place of the `PLIVO_*` variables.

The form is already protected by a hidden honeypot field, a minimum fill time, and a same-origin check. Turnstile is only needed if spam gets through.

## Check before launch

- [ ] DoorDash link (`links.doordash`): now DoorDash's "O2 Eatery - Berkeley" store (1746 Solano Ave). The first link pointed at a different restaurant (O2 Valley). Click it once to confirm.
- [ ] Reservation rules: party limit 12, 15-minute slots, last seating 45 min before close, at least 60 min notice.
- [ ] Reviews in `src/data/reviews.json`, copied from the current site. Becca S. reads like a real guest; **Sarah K. and Mike T. read like website-builder sample text**. Confirm with the owner or replace them with real ones.
- [ ] Facebook page address (`links.facebook`, `links.facebookMessage`): none could be found, so Facebook is hidden for now.
- [ ] Google review links (`links.googleReviews`, `links.googleWriteReview`).
- [ ] Photo labelled as a croffle in `src/assets/plates/croffle.png` (it isn't named in the UI).
- [ ] Map pin coordinates (`geo` in `site.json`, empty for now; maps use the address).
- [ ] Menu replaced from the PDFs.
- [ ] Some directory listings show the restaurant as "temporarily closed"; update those profiles (Google Business Profile, Yelp) when the site goes live.
