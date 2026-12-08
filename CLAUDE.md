# CLAUDE.md — The Slime Co Website

## Project Overview

**Entity:** Dossco Designs (DD)
**Project:** The Slime Co — slime powder kit e-commerce site
**Business:** Partnership between Jason Doss and Trav Eslinger. Slime powder kits sold via Shopify and Amazon. This site is the marketing/direct-sales channel.
**GitHub Org:** DosscoDesigns
**Task Tracking:** GitHub Issues on `DosscoDesigns/slime` (`gh` CLI or `mcp__github__*` tools) — Linear not used for DD
**Documentation:** `BRAIN/20-DD/2010-Projects/The-Slime-Co/`

## CRITICAL: Recipe is Proprietary

**NEVER share, output, or include the slime recipe (ingredient ratios, formulas, measurements) in any code, comments, docs, or responses.** The recipe lives in `BRAIN/20-DD/2010-Projects/The-Slime-Co/The-Slime-Co.md` and is confidential. Marketing copy should say "proprietary formula" or "premium powder" — never specifics.

**The one sanctioned place the recipe is used in the app** is the admin batch
calculator (`/admin/manufacturing`). It reads the recipe at request time from the
server-only `SLIME_RECIPE` env var (vault: `op://THESLIMECO/slime.recipe`), after
`requireAdmin()`, and renders only computed amounts. The repo holds the math
(`src/lib/manufacturing.ts`) and the loader (`src/lib/recipe.ts`), never the numbers;
tests use an obviously fake recipe. Never add a fallback/default recipe in code.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Animation | Framer Motion |
| Payments | Stripe (PaymentIntents + Elements) |
| Package Manager | pnpm |
| Deployment | Vercel (live — `main` auto-deploys to production) |

## Port Allocation

| Port | Service | Start Command |
|------|---------|---------------|
| 1500 | Dev server | `pnpm dev` |

**Do NOT use default port 3000.** Port is set in `package.json` scripts.

## Essential Commands

```bash
pnpm dev          # Start dev server on port 1500
pnpm build        # Production build
pnpm lint         # Run ESLint
```

## Project Structure

**This is no longer a single-page site** — see *Page structure* below for the
routes. The storefront sections still compose `src/app/page.tsx`:

```
src/
  app/
    page.tsx              # Storefront (Hero → Products → … → CTA)
    layout.tsx            # Root layout, metadata, fonts, Analytics
    globals.css           # Tailwind config, CSS custom properties, theme colors
    kits/[slug]/          # One page per kit, generated from KIT_TIERS
    feed/products.xml/    # Google Merchant Center feed
    api/
      checkout/route.ts   # Stripe PaymentIntent creation
      webhook/route.ts    # payment_intent.succeeded → emails + GA4 purchase
  components/
    Navigation.tsx        # Fixed nav with scroll effects, mobile hamburger
    Hero.tsx              # Animated hero with parallax, floating blobs
    Products.tsx          # Product cards with pricing (3 tiers)
    HowItWorks.tsx        # 4-step process with alternating layout
    About.tsx             # Origin story + use case cards
    FAQ.tsx               # Accordion FAQ with AnimatePresence
    CTA.tsx               # Final call-to-action section
    Footer.tsx            # Footer with links (server component, no JS)
    PageShell.tsx         # Shell for policy pages
    GuideShell.tsx        # Shell for the use-case guides
    Analytics.tsx         # GA4 + Plausible mount point
```

## Environment Variables

Copy `.env.example` to `.env.local` and fill in values:

| Variable | Description |
|----------|-------------|
| `STRIPE_SECRET_KEY` | Stripe secret key (sk_test_...) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (pk_test_...) |

**Never commit `.env.local` or any file containing real keys.**

## Stripe Integration

**🚨 PRODUCTION TAKES REAL MONEY (since 2026-09-03).** `main` auto-deploys to
`www.theslimecompany.com` via Vercel (`dossco/slime`), so **a merge to `main` is a
production release** — there is no staging step. Since the 2026-12 cutover, Slime has
its **own Stripe account**, `acct_1UkD2rRUtpyKbXgO` (The Slime Guys LLC), and its own
Shippo account. Secrets live in the 1Password **THESLIMECO** vault (`slime.stripe.prod`,
`slime.shippo.prod`, `slime.mailgun.prod`, …). Orders before the cutover live in DD's
Stripe account (`acct_1KqoeGD4Rj7DgZGG`, `op://DEV/dd.stripe.prod`); refund those there.
- **The secret key is a restricted key (`rk_live_`).** It needs write access to
  PaymentIntents and Refunds, and read access to Charges. Adding a Stripe call to the
  code may need a new permission on the key, or the call fails in production only.

- **PaymentIntents + Stripe Elements**, not Checkout Sessions. That's why there's no
  `allow_promotion_codes` — discounts are computed server-side (`src/lib/coupons.ts`).
- **Products** are in `src/lib/products.ts` (`KIT_TIERS` 20/40/80 gallon + `ADDON_DEFS`),
  not in the API route and not in the Stripe Dashboard.
- **Never trust a client-supplied price.** `priceCart()` recomputes every line from the
  kit config; the client sends a coupon *code*, never an amount.
- **`computeOrderTotals()` in `src/lib/pricing.ts` is the single place totals are
  assembled** — both `/api/checkout` and `/api/checkout/update-amount` call it. Don't
  reintroduce per-route math.
- **Shipping is a live Shippo quote at checkout** (since 2026-11-25). `/api/checkout/update-amount`
  turns the cart into one parcel (`parcelForCart`), quotes the address, and offers the services
  in `SERVICE_OPTIONS`, defaulting to the cheapest UPS ground service, at carrier rate + $1.50
  handling. Free default service at $100+ subtotal (tested *pre*-discount, so a coupon can't push
  an order under the line); upgrades then cost only the difference. If Shippo fails, the order
  goes through at a flat $7.99. PO boxes get USPS only (UPS can't deliver to them).
  **Weights, boxes, handling and the service list are in `src/lib/shipping-config.ts`.** That is
  the table to update when a real scale reading replaces an estimate.
- **The client sends only a shipping option ID, never an amount.** The quote is cached in the
  PaymentIntent's metadata (`ship_quote`, keyed on address + parcel + subtotal), which only our
  routes write. Checkout refuses to confirm payment until a final sync succeeds; the initial
  PaymentIntent carries no shipping.
- **FL sales tax** 7.5% on the discounted subtotal, never on shipping.
- **Google shipping:** the feed carries per-kit shipping weight and dimensions, and the JSON-LD
  has no `shippingDetails` (a fixed rate would contradict live quotes). Merchant Center's
  account-level service must be **carrier-calculated** (UPS Ground from 32003, +$1.50, free at
  $100+). Until that is set, `CARRIER_CALCULATED_IN_MERCHANT_CENTER = false` in the feed route
  keeps a $7.99 fallback price in the feed; flip it once MC is configured.
- **Tracking email** goes out automatically when a label is bought in the admin, with a separate
  copy to info@. Order notifications (`ORDER_NOTIFICATION_EMAIL`) also go to info@.
- **Webhook:** `/api/webhook` on `payment_intent.succeeded` → Mailgun order email.
  The live endpoint is on API version **2026-11-18** (the old DD endpoint was pinned to
  2020-08-27, which predates `latest_charge`). `resolveCharge()` handles both; don't
  "simplify" it back.
- **`NEXT_PUBLIC_*` is baked into the bundle at build time**, so an env-var change needs
  a redeploy. Verify by grepping the served `/_next/static/*.js` chunks for
  `pk_live`/`pk_test`, not the HTML.

## Product Decisions

- **Buckets are a NO-GO as a shipped add-on** (removed 2026-09-03). Eight nested 5-gal
  pails bill ~41 lb *dimensional* against ~16 lb actual; FL→CA is ~$90 delivered against
  $48 of product. Customers buy their own locally. Buckets are still purchased
  **internally** for mixing/storing powder — that's unrelated.
- **Removing an add-on requires a cart migration.** `priceKitCents()` throws on an
  unknown add-on, so a returning customer's stale `localStorage` cart would 400 at
  checkout. `pruneRetiredAddons()` in `CartProvider.tsx` runs in both the read path and
  the render path — both are needed.
- **`ADDON_DEFS.bulk`** implements quantity breaks (complete bundles at bundle price,
  remainder at unit). Currently unused; sprayers are the likely next user.

## Analytics

**Two vendors, deliberately.** GA4 has a real e-commerce schema and is the only
path to Google Ads / Merchant Center conversion data, but it is cookie-based and
ad-blocked for a meaningful slice of traffic. Plausible is cookieless and
survives blockers, so it is the honest traffic denominator. The GA4 number is the
*shape*, the Plausible number is the *size*.

- **`src/lib/analytics.ts`** is the only place a component calls analytics. It
  fans out to both vendors, never throws, and no-ops entirely when the env vars
  are unset (which is what local dev and previews want).
- **`src/lib/ga-items.ts`** holds the pure item mapping — no React, no vendor
  SDK — because the Stripe webhook needs the same mapping. One mapping is the
  only reason GA4's revenue reconciles with Stripe's. **Add-ons are split out
  from the kit** at the kit's *base* price, which is what makes attach rate
  answerable; a test pins the sum back to the charged amount.
- **`purchase` is sent SERVER-SIDE from the webhook**, never from `/success`.
  A closed tab still paid, the browser doesn't know the authoritative amount,
  and gtag.js is blockable. It carries its own idempotency flag
  (`ga_purchase_sent_at`) because Stripe retries the webhook on a mail failure
  and an un-flagged purchase recounts revenue in a way that looks plausible.
  **Don't also fire it client-side** — Plausible's revenue goal is the only
  thing on `/success`.
- **Measurement Protocol answers 204 to anything**, valid or garbage. Set
  `GA_DEBUG_MP=1` to route to the validating endpoint when changing that code;
  it validates *without recording*, so leave it unset in production. **It
  validates the payload only — a bogus `api_secret` returns the same empty
  `validationMessages` as a real one** (verified 2026-09-09). The only proof a
  credential works is a real event showing up in GA4 Realtime.
  `session_id` + `engagement_time_msec` are effectively required or events land
  in DebugView and never in a standard report.
- **`NEXT_PUBLIC_*` is baked in at build time** — setting a measurement id in
  Vercel needs a redeploy.
- **Plausible uses the token-based loader** (`NEXT_PUBLIC_PLAUSIBLE_SRC`, the
  full `https://plausible.io/js/pa-<token>.js` URL), not the older
  `data-domain` + `script.<extensions>.js` form. The domain is compiled into
  that bundle, extensions default to on, and pageviews follow
  `history.pushState` — so `next/link` navigations are counted. The event API
  is unchanged: `plausible(name, { props, revenue })`.
- **No consent banner**, on purpose: US-only shipping, no remarketing, so
  CCPA notice-plus-opt-out applies rather than prior consent. The trigger that
  changes it (EEA/UK ad traffic ⇒ Consent Mode v2) is documented in
  `Analytics.tsx`.
- **Adding or removing a vendor means editing `/privacy` in the same commit.**
  The policy names each one. A privacy policy that misdescribes the site is a
  representation to customers and to Google.

## Page structure

The site is no longer one page. `src/app/` now holds:

| Route | Purpose |
|---|---|
| `/` | storefront |
| `/kits/[slug]` | one page per kit, statically generated from `KIT_TIERS` |
| `/shipping-returns`, `/privacy`, `/terms`, `/contact` | crawlable policies — Merchant Center requires these |
| 5 guide pages | use-case content (`Footer.tsx` lists them) |
| `/feed/products.xml` | Google Merchant Center product feed |

- **Kit identity lives in `products.ts`** — `slug`, `sku`, `image` (with real
  width/height), `description`. JSON-LD, the feed, the kit page and GA4's
  `item_id` all read from it. Slugs are indexed URLs and feed links: **changing
  one needs a 301.**
- **`productNode()` in `StructuredData.tsx` is the single Product node.** The
  kit page and the home page both call it, so their prices cannot disagree.
  JSON-LD is scoped: Organization/WebSite from the layout, Products only where
  they are the subject.
- **`pageMetadata()` in `site.ts`** gives every route its title, description and
  self-referencing canonical. Use it; don't hand-roll `metadata`.
- **`seo-surface.test.ts` fails the build when a new public page isn't in
  `sitemap.ts`**, naming the route. Add it to the sitemap, or to that file's
  `INTENTIONALLY_UNLISTED` with a reason.
- **The feed, the JSON-LD and the visible price are asserted equal in tests.**
  A feed that disagrees with the landing page is a Merchant Center suspension,
  not a warning.

## SEO is a standing requirement, not a project

**Every change and every deployment must leave the site's SEO the same or better,
and must actively look for improvements — this is not a one-time task that was
finished.** Organic search is the only acquisition channel this site has; there is
no ad spend. The competitor (Party Goat) outranks us almost entirely on content
depth, so ceded ground is expensive to win back.

**On every change, before committing:**

- **Never regress the surface.** `src/lib/site.ts` is the single source for the
  canonical host, name and description; `layout.tsx` metadata, `sitemap.ts`,
  `robots.ts` and `StructuredData.tsx` all read from it. Changing one by hand
  instead of the shared constant is how these drift.
- **New route ⇒ add it to `sitemap.ts`**, give it a real `<h1>` and page-level
  `metadata` (title, description, canonical), and decide explicitly whether it
  should be indexed. Anything post-purchase or with an id in the query string is
  `noindex` (see `src/app/success/layout.tsx`).
- **Pricing, shipping or availability change ⇒ the JSON-LD must follow.** It reads
  from `products.ts`/`pricing.ts` for exactly this reason. Structured data that
  disagrees with the visible price is a Merchant Center disapproval.
- **New image ⇒ real descriptive `alt`, and explicit `width`/`height`** (CLS is a
  ranking input). Write alt text against the full-size original, not a thumbnail.
- **Don't regress Core Web Vitals.** LCP is the hero image. Adding blocking
  script/font/animation work above the fold is a ranking cost, not just a UX one.
- **Copy edits are SEO edits.** Headings carry keyword weight; prefer wording that
  a buyer would actually search ("slime powder kit", "slime the teacher
  fundraiser", "color run") over pure brand voice, where the two conflict.

**Scan for opportunities as part of the work, don't wait to be asked.** When
touching the site, check whether a page deserves to exist, an existing page is
thin, structured data could be richer, or a query we should own has no page. Say
so even if it isn't in scope.

**Verify, don't assume.** Build, then check the served output — JSON-LD parses,
head tags render, `/robots.txt` and `/sitemap.xml` return 200. `NEXT_PUBLIC_*` and
metadata are baked at build time, so a change needs a redeploy to take effect.

## Manufacturing & traceability (admin)

Flow: **Mix** (`/admin/manufacturing`: calculator → log the pouches filled) → **Package**
(`/admin/packaging?batch=YYMMDD-RUN`, defaults to the batch just logged) → **Labels**
(`/admin/labels/<packing run #>`). **Batches** (`/admin/batches`) lists pouches on hand per
mixing run, the packed history, and trace search.

- **Bulk lot** `YYMMDD-CC-RUN` (RD/YL/GR/BL), one per color per mixing run; the batch is the run.
  On hand only ever comes from logged batches — there is no manual on-hand entry.
- **Label code:** a single-color kit filled from one bulk lot prints that lot's code. Multis,
  and kits spanning lots, print `MP-YYMMDD-NN` (own counter). One MP code = one exact set of
  lots; `slime.pack_components` records it. `packKits()` in `src/lib/lots.ts` fills each kit
  from one lot where it can, big single-color kits first; the planner previews with the same
  function the server records with, inside a transaction with the bulk lots locked.
- **DB:** `slime` schema in DD's Supabase (migrations in `db/migrations/`, applied by `dd`),
  reached only as role `slime_app` via `SLIME_DATABASE_URL`. **Never expose `slime` through the
  Supabase Data API** — DD's admin bundle ships a service key.
- **Kits:** 1 pouch ≈ 5 gal → 20/40/80 gal = 4/8/16 pouches; multi = even split across colors.
  Variant → seller SKU/FNSKU map is `AMAZON_LISTINGS` in `src/lib/packaging.ts`; a new FBA
  listing (e.g. Blue) must be added there before it can be packed.
- **Labels:** DYMO 30334 (2¼×1¼) printed from the browser on the MBP; FNSKU Code 128 is the
  only barcode, lot is plain text.

## Design System

- **Theme:** Dark background (#0a0a0a), lime green (#a3e635) primary accent
- **Colors:** Lime (primary), Purple, Pink, Cyan (accents)
- **Fonts:** Geist Sans + Geist Mono (Google Fonts via next/font)
- **Animation philosophy:** Spring physics, scroll-linked motion, entrance animations on viewport intersection. Every interactive element should feel alive.
- **Images:** Real launch-event photography in `public/photos/` — pre-optimized WebP with
  EXIF stripped, referenced via plain `<img>` + `srcSet` (not `next/image`, to avoid
  Vercel image-transformation cost). Regenerate derivatives with
  `TEMP/optimize-photos.py`; originals live in iCloud, not the repo. The hero backdrop
  is a placeholder pending a hero video.

## Done Checklist

Before committing:
- [ ] `pnpm build` passes
- [ ] `pnpm lint` passes
- [ ] No recipe details in any file
- [ ] No secrets in staged files
- [ ] `.env.example` updated if env vars changed
- [ ] No debug/test files outside `TEMP/`
- [ ] **SEO not regressed, and improvements looked for** — new routes in
      `sitemap.ts` with their own metadata and `<h1>`; JSON-LD still matches the
      visible price/shipping/availability; every new image has real `alt` plus
      `width`/`height`; nothing new blocking above the fold. See *SEO is a
      standing requirement* above.
