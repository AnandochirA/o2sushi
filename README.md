# O2 Sushi website

Static site for O2 Sushi, 977 San Pablo Ave, Albany. Built with Astro, GSAP and Lenis, on the same building blocks as the O2 Eatery site, with its own evening, Japanese-restaurant look. One small serverless function sends table requests to the owner's phone as Telegram messages.

| Page | What it does |
|---|---|
| `/` | Home: noren-curtain intro, hero, the family story, signature rolls, hanging menu tags, kitchen dishes, sake, quick booking and ordering, guest reviews (once there are real ones), visit, O2 Eatery |
| `/menu/` | Full menu from `src/data/menu.json`, sticky section tabs, dish photos on hover (thumbnails on phones) |
| `/reserve/` | Table requests for Wednesday to Friday → Telegram alert to the owner. Saturdays and Sundays are walk-in. Works without JavaScript too |
| `/order/` | DoorDash delivery and pickup |
| `/visit/` | Address, map links, live open/closed status, hours, good-to-know notes |
| `/contact/` | No form: an Instagram message (and Facebook, once added), the phone, and booking |
| `/privacy/` | Privacy and accessibility statement, including how requests and texts are handled |
| `/terms/` | Terms of use: table requests and how we text guests |
| `/api/reserve` | the table-request function: POST sends the alert, GET says whether alerts are set up |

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

DoorDash's logo sat in the bottom-right corner, so each photo is cropped just above it (the dish ends up a little larger, too). Do the same for any new DoorDash photo, after grading:

```bash
python3 scripts/crop-photo.py src/assets/photos/name.jpg
```

If the owner can get the originals, grade those (no crop needed) and drop them in under the same names.

## Deploy (Vercel)

1. In Vercel, **Add New → Project**, import `AnandochirA/o2sushi`. The framework (Astro), build command and output folder come from `vercel.json`; nothing to change.
2. Add the environment variables from the next section under **Settings → Environment Variables**, then redeploy.
3. Add the domain under **Settings → Domains**, and set **`SITE_URL`** to it (for example `https://o2sushi.com`). Canonical links, the sitemap, `robots.txt` and the share image all use it. Without it the site falls back to the Vercel production address.

`astro.config.mjs` adds a Content Security Policy to every page, so only the site's own scripts and styles run. If you add a third-party script or embed, allow its address there too. It also turns on link prefetching: pages start loading when a pointer rests on a link or a finger lands on one.

Vercel's free Hobby plan is for non-commercial use only. A restaurant site needs the Pro plan (or Cloudflare Pages, which allows commercial sites on its free plan).

Every push to `main` then deploys. `vercel.json` also sets the security and cache headers, and sends `noindex` on every `*.vercel.app` address so the preview copy stays out of Google.

`api/reserve.js` is the reservation function (Node.js runtime). The code behind it is `src/lib/reserve-handler.js`, which doesn't depend on Vercel.

## Table request alerts (Telegram)

> **Switched off for now.** `reservations.online` is `false` in `src/data/site.json`, so the site says online booking is coming soon and asks guests to call. Once alerts are set up and tested, set it back to `true`.
>
> While it's off, every "Book a table" button becomes "Call to book" and dials the restaurant (`src/lib/booking.js`), and the phone action bar shows Menu in place of Book. They all switch back on their own.

When a guest sends a request, the owner gets a Telegram message like this from the restaurant's bot (the first line in bold):

```
O2 Sushi: new table request
Fri Dec 18, 6:30 PM - party of 4
Jane Doe
+1 510-555-0123
Note: window seat please
Text the guest to confirm.
```

The number is tappable in Telegram (call, or copy it into a text). The owner replies to the guest from their own phone to confirm. The guest sees "Request sent" only if the alert actually went out. Otherwise they're asked to call.

The form offers Wednesday, Thursday and Friday only (`reservations.days`), seatings every 15 minutes from 5:00 to 8:15 PM, up to 60 days ahead and at least an hour ahead. Parties of 9 or more are asked to call.

Alerts come from a **Telegram bot**: free, instant, and with no carrier registration, because they aren't text messages. One bot serves both O2 sites; each alert starts with the restaurant's name.

| Variable | Value |
|---|---|
| `TELEGRAM_BOT_TOKEN` | the bot's token from @BotFather, like `123456789:AA...`. Anyone with it can post as the bot, so keep it in Vercel only |
| `TELEGRAM_CHAT_ID` | who gets the alerts: the owner's chat ID (a number), or a group's (starts with `-`). Several, comma-separated |
| `SITE_URL` | the public address, e.g. `https://o2sushi.com` |
| `SMS_DRY_RUN` | optional: `1` logs the alert instead of sending it (for testing) |
| `TURNSTILE_SECRET_KEY` | optional bot check; also put the site key in `site.json` → `reservations.turnstileSiteKey` |

The form is already protected by a hidden honeypot field, a minimum fill time and a same-origin check. Turnstile is only needed if spam gets through.

### Going live

1. **Telegram on the owner's phone.** Install Telegram (App Store or Google Play) and sign up with the owner's number.
2. **Create the bot.** In Telegram, open **@BotFather** (the official one, with the blue check), send `/newbot`, give it a name people will see (for example "O2 Requests") and a username ending in `bot` (for example `o2_requests_bot`). BotFather replies with the bot's **token**. Skip this step for the second site: both use the same bot.
3. **Say hello to the bot.** On the owner's phone, open the new bot (search its username) and tap **Start**. A bot can only message people who have started it. To alert several people, make a Telegram group instead, add them and the bot, and send one message in the group.
4. **Find the chat ID.** In a browser, open `https://api.telegram.org/bot<token>/getUpdates` with the token in place of `<token>`. Find `"chat":{"id":` followed by a number: that's the chat ID (a group's starts with `-`). If the page shows `"result":[]`, send the bot another message and reload.
5. **Vercel settings.** In the `o2sushi` project: Settings → Environment Variables, add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` for Production, then redeploy (Deployments → the latest one → Redeploy). Do the same in the `o2eatery` project with the same two values.
6. **Check.** Open `/api/reserve` on the live site in a browser. It sends nothing and shows no token or chat ID:

   ```json
   {"ready":true,"provider":"telegram","recipients":1,"dryRun":false,"missing":[],"problems":[]}
   ```

   If `ready` is `false`, `missing` names the variable to add and `problems` says what looks wrong.
7. **Real test.** Send a table request on the site, named "Test" with the note "test, please ignore". The bot's message should arrive within seconds. If it doesn't, Vercel → Logs shows `telegram failed:` with Telegram's reason: `chat not found` means the chat ID is wrong or the owner hasn't tapped Start, and `bot was blocked by the user` means the owner stopped the bot (open it and tap Start again).

### Texts instead (Plivo or Twilio)

The code can still send an ordinary text instead, through Plivo or Twilio, when Telegram isn't set up (Telegram wins if both are). US carriers only deliver texts from a registered number, and Plivo declined this use (alerts to the owner), so this needs a provider that approves it. Settings: `PLIVO_AUTH_ID`, `PLIVO_AUTH_TOKEN` and `PLIVO_FROM` (or `PLIVO_POWERPACK_UUID`), or `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM` (or `TWILIO_MESSAGING_SERVICE_SID`), plus `OWNER_PHONES`: the mobiles that get the texts, comma-separated.

## Check before launch

- [ ] Domain: decide it, add it in Vercel and set `SITE_URL`. Then point the O2 Eatery site's O2 Sushi links at it (`sister.url` in its `site.json`).
- [ ] DoorDash (`links.doordash`): store 52541183, from the link the owner's side gave. Search lists it as "O2 Sushi, Albany", but it couldn't be opened from the build machine. Click it once, and the pickup link too.
- [ ] Instagram (`links.instagram`, `links.instagramMessage`): `@o2.sushi` is printed on the paper menu but couldn't be opened from here. Click it once.
- [x] Phone 510-998-9484: O2 Sushi's own number, from the owner's side (December 2026).
- [ ] Facebook page (`links.facebook`, `links.facebookMessage`): none found, so Facebook is hidden for now.
- [ ] Google listing: the address was Sumo Sushi before, and some map apps may still show that name. Once Google shows O2 Sushi, add `links.googleReviews` and `links.googleWriteReview`, and update Google Business Profile and Yelp.
- [ ] Reservation rules: party limit 8, 15-minute slots, seating until the 9 PM close (`lastSeatingMinutesBeforeClose` is 0), at least 60 minutes' notice. Party size, slots and notice are defaults, not yet confirmed by the owner.
- [ ] Menu: the **O2 Special Roll** has no description (the printed menu repeats the Dragon roll's). Beer is printed "6 | 9" under a glass | bottle heading, and sake has no pour sizes.
- [ ] Reviews: none yet. Yelp has some, but they couldn't be read from here; add at least 3 real quotes, word for word, to show the section.
- [ ] Photos: they come from DoorDash's shoot (the logo is now cropped out). Confirm the owner may use them on their own site, or get the originals.
- [ ] Map pin coordinates (`geo` in `site.json`, empty for now; maps use the address).
