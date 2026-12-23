# NUMARATECH — website

Corporate website for NUMARATECH: a UAE accounting and tax consultancy that also
builds its own platform. Built with [Astro](https://astro.build) as a fully
static site and deployed to Cloudflare Workers static assets.

```
npm install
npm run dev      # http://localhost:4321
npm run build    # → dist/
npm run preview  # serve dist/ locally
npm run check    # astro check — type and template diagnostics
npm test         # check + build + security headers + HTML validation
```

Node.js 24 is pinned in `.node-version`; Cloudflare's build reads the same
file, so production builds on the version the checks ran on.

---

## Deploying to Cloudflare Workers

This is a **Workers** project with static assets — the build runs
`wrangler deploy`. (Pages would be `wrangler pages deploy`; the two take
different `wrangler.toml` keys, so do not mix them up.)

Every page is a static file. One thing runs on the server: `/api/enquiry`
(`worker/`), which turns a form into an email. There is no database, no secret
and no third party.

### 1. Deploy from `main`, and let wrangler do the build

Two things caused
`✘ [ERROR] Could not detect a directory containing static files`:

1. **Cloudflare was building `main`, which held only `README.md`.** No
   `wrangler.toml`, no `package.json`, nothing to build. Note the wording: that
   message is what wrangler emits when it finds *no assets configuration at
   all*. When the config is present but `dist/` is missing you get a different
   error naming `assets.directory` — a useful way to tell the two apart.
2. **No build step ran before `wrangler deploy`,** so `dist/` never existed.

The site now lives on `main`, and `wrangler.toml` carries a `[build]` block:

```toml
[build]
command = "npm install --no-audit --no-fund && npm run build"
```

That makes `npx wrangler deploy` self-sufficient from a bare clone — it installs
and builds before uploading. A deploy-only pipeline with **no dashboard build
command** now works.

| Setting | Value |
| --- | --- |
| Branch | `main` |
| Build command | optional — `npm run build` if you want it explicit |
| Deploy command | `npx wrangler deploy` |
| Node version | 24, read from `.node-version` (22.18 is the oldest that runs the tests) |

Check the whole path locally before pushing. Delete `dist/` first, so you are
testing the build hook rather than a stale directory:

```
rm -rf dist && npx wrangler deploy --dry-run
```

Expect `[custom build]` output, then `✨ Read … files from the assets directory
…/dist`, and the bindings `ENQUIRY_MAIL`, `ASSETS` and the two rate limits.

### 2. What wrangler.toml declares

```toml
name = "numaratech"
compatibility_date = "2026-07-30"
main = "worker/index.ts"                # sees /api/* only

[assets]
directory = "./dist"
binding = "ASSETS"
run_worker_first = ["/api/*"]
html_handling = "auto-trailing-slash"   # matches Astro's trailingSlash: 'always'
not_found_handling = "404-page"         # serves the built /404.html
```

This file is public, so **never put a secret in it**. `[vars]` holds one plain
value, the mailbox the forms are sent to (see "The forms" below).

### 3. Set the production hostname

The production origin, `https://numaratech.me`, is written once, in
`site.config.mjs`. `astro.config.mjs`, `src/consts.ts` and the generated
`robots.txt` all read it, so canonical URLs, Open Graph tags, `sitemap.xml` and
the `Sitemap:` line follow. A wrong value silently publishes canonical tags
pointing at a domain you do not control, so change it nowhere else.

### 4. The forms

Four forms post to the site's own endpoint, `/api/enquiry`
(`worker/enquiry.ts`): the checklist and call forms on `/start/`, and the call
and enquiry forms on `/contact/`. The endpoint checks what was typed, writes one
email and sends it to the practice through Cloudflare Email Routing. The site
keeps no copy.

- **Where they go:** `ENQUIRY_TO` in `wrangler.toml`. To change it, verify the
  new address in the Cloudflare dashboard first (numaratech.me → Email → Email
  Routing → Destination addresses), then change it in **both** places in
  `wrangler.toml`. The Worker cannot email any other address.
- **What the visitor sees:** the answer in place, beside the form. If the email
  does not go, nothing typed is lost, and the same details are offered as a
  WhatsApp message. With JavaScript off, each is an ordinary form that lands on
  `/contact/sent/`, the checklist, or `/contact/not-sent/`.
- **The wait:** "sent" is said only once Outlook has accepted the email, which
  takes about ten seconds. The page says so after two. A visitor who leaves in
  the meantime does not lose the enquiry: `worker/index.ts` asks Cloudflare to
  finish the work. With no answer after 30 seconds the page says it cannot tell
  whether it went, and offers WhatsApp.
- **Spam:** a hidden trap field, a same-site check, a size limit and a rate
  limit (4 a minute from one visitor, 12 a minute in all).
- **Logs:** which form, the outcome, and the names of any wrong fields. Never
  what was typed.
- **Fields:** the form components (`LeadForm.astro`, `CallForm.astro`) and the
  endpoint share their field names. `npm run test:unit` tests the endpoint;
  `npm run verify` fills in every form in a browser, every way it can go.

### 5. What the deployment config files do

| File | Purpose |
| --- | --- |
| `wrangler.toml` | Declares the Worker, its static files, and the forms' mailbox and limits |
| `worker/` | The form endpoint, `/api/enquiry` |
| `public/_headers` | CSP and security headers; immutable caching for fonts and hashed assets |
| `public/robots.txt` | Crawl policy and sitemap pointer |
| `src/pages/sitemap.xml.ts` | Generates `sitemap.xml` at build time |

The CSP in `_headers` allows **no outside origin at all**: fonts, styles,
scripts, images and forms are first party. The browser refuses anything else.
Widening the policy fails `npm run build`, and a page that asks another site for
anything fails `npm run verify`. Both are on purpose: the privacy notice says
neither happens.

---

## Pages

The site presents **two offerings, kept deliberately separate**: the licensed
advisory practice and the software platform. That separation is load-bearing —
see "Positioning" below before editing copy.

| Route | Purpose |
| --- | --- |
| `/` | Home |
| `/start/` | Landing page for adverts, WhatsApp and LinkedIn: one job, to get a call or a message |
| `/advisory/`, `/advisory/<group>/` | The licensed practice, in three groups |
| `/advisory/<group>/<service>/` | One page per key service, with its fixed fee (`src/key-services.ts`) |
| `/fees/` | Every fixed fee (`src/fees.ts`) |
| `/case-studies/`, `/partners/`, `/changing-accountants/` | Proof, white-label work, moving to us |
| `/tools/` | Free tools: e-invoicing check, VAT calculator, Small Business Relief check, Corporate Tax estimator |
| `/platform/` | Platform overview |
| `/platform/corporate-tax/` | Corporate Tax Engine + free browser-side estimator |
| `/platform/fs-studio/` | FS Studio (IFRS financial statements) |
| `/services/` | Platform implementation, remediation, automation, support |
| `/about/` | Positioning, beliefs, boundaries |
| `/insights/` | Articles, checklists and the Regulatory Brief |
| `/contact/` | Ask for a time, or write; `/contact/sent/` and `/contact/not-sent/` answer a form sent without JavaScript |
| `/privacy/`, `/terms/`, `/security/` | Legal, and how data is looked after |
| `/404.html` | Not found |

The `/advisory/` page carries `#corporate-tax`, `#accounting` and `#compliance`
anchors, linked from the nav flyout and the footer. If you rename or remove a
practice area, update `NAV` and `FOOTER_NAV` in `src/consts.ts` to match.

### Positioning — read before editing copy

NUMARATECH is a **licensed accounting and tax consultancy** (registered as
NUMARATECH FOR ACCOUNTING AND TAX CONSULTANTS) **and** the builder of the
platform. The site never says we don't advise — we do, under a signed
engagement letter. What it says instead is that *nothing on the website* is
advice and that reading it creates no advisory relationship.

Getting this distinction wrong in either direction is a real problem, so if you
touch this copy, keep all four of these true:

- `/advisory/` presents a practice that takes engagements and forms judgements.
- `/terms/` disclaims advice **through the website**, not advice as such, and
  states that an advisory relationship begins only on a signed engagement letter.
- `/about/` "Boundaries" says what we genuinely are not — your auditor, a law
  firm, an advice channel on this website, a replacement for your ledger — and
  does *not* claim we give no advice.
- `/services/` is platform implementation, distinct from advisory, and
  cross-links to `/advisory/` so neither audience lands in the wrong place.

---

## The design system

`src/styles/global.css` is the whole system, and the **only** file permitted to
contain a colour literal. Everything else references a token. It implements the
NUMARATECH brand rules:

- Thin navy and teal rules on white. No rounded corners, shadows, gradients or
  cards. `border-radius: 0` is enforced on `*` so a stray component cannot
  reintroduce rounding.
- **One solid navy element per view, maximum** — normally the primary button.
  `CtaBand` takes a `primary` prop for this: the home page spends its one navy
  element on the hero, so its band passes `primary={false}`.
- Inputs are never below `16px`, which is the threshold at which iOS Safari
  zooms on focus and breaks the layout.
- Figures use `tabular-nums`, are right-aligned and never wrap (`.nt-fig`).
- Print is a first-class output — see below.

Contrast ratios against white are recorded in a comment beside every colour
token. `--nt-teal-500` is 3.00:1 and is marked **decorative**: rules, marks and
text on navy only, never text on white. Use `--nt-teal-700` (5.68:1) for accent
text.

### The "futuristic" device

The brief asked for a futuristic feel; the brand forbids gradients, glows and
shadows. The resolution is technical-instrument precision rather than neon: a
hairline drafting grid (`.nt-field` / `.nt-field__rules`), crosshair
registration marks (`.nt-mark`), monospace micro-labels with numeric section
indices, and thin SVG line diagrams. Every one of those is built from 1px
rules, so nothing breaks a brand rule.

The grid is constrained to the content field width and centred, so its rules
land on the same column edges as the type. A grid that does not align to the
type reads as noise.

### Print

`@media print` remaps the tokens to a single-ink palette, drops the chrome, and
sets break rules so a figure is never orphaned from its label.

Pages that produce a computation print the computation rather than the page. A
control sets `data-print-scope` on `<body>`; the region marked
`data-print-region` survives and everything else in `<main>` is dropped for that
job. See the print button on `/platform/corporate-tax/`.

### Typography

Inter (variable) and JetBrains Mono, both self-hosted from `public/fonts/` and
preloaded. No external font requests, which is what lets the CSP stay strict.

---

## The Corporate Tax estimator

There are **two** calculators, and they are intentionally different things.

### 1. The free on-site estimator

`/platform/corporate-tax/#estimator` runs entirely in the browser. Nothing the
visitor types is transmitted or stored — worth preserving, since it is stated as
a privacy claim on that page, in `/privacy/` and in `/terms/`. It is ungated:
no email required, which is what makes it useful as a credibility demo and for
search.

### 2. The full, gated calculator — configurable

The full tool is hosted outside this site. Its URL is a **single config value**
so you can point it at whichever deployment is current (the Base44 build, your
Cloudflare build, or anything later) without touching page markup.

In `src/consts.ts`:

```ts
export const CALCULATOR = {
  url: 'https://numaratech.base44.app', // ← swap to your Cloudflare URL
  label: 'Open the full Corporate Tax calculator',
  note: 'Handles free zone qualifying income, groups, loss relief …',
  gated: true,   // appends a line warning it asks for contact details
} as const;
```

- Change `url` to move every link to the full calculator site-wide.
- Set `url` to `''` to **hide every link to it** — the block disappears
  entirely and the free estimator carries on working. Useful if the external
  tool is down or being migrated.
- `gated: false` drops the "Asks for your details before showing results" line.

Links render through `hasCalculator()`, so an empty URL never produces a dead
link.

Statutory parameters live in `UAE_CT` in `src/consts.ts`:

| Parameter | Value |
| --- | --- |
| Standard rate | 9% above the zero band |
| Zero band ceiling | AED 375,000 |
| Small Business Relief revenue cap | AED 3,000,000 |
| Regime in force | Financial years beginning on or after 1 June 2023 |

> **These are also duplicated as constants at the top of the inline script in
> `src/pages/platform/corporate-tax.astro`,** because Astro bundles that script
> separately from the page module. If a rate or threshold changes, update both.

The estimator models only the zero band and a Small Business Relief election. It
does not model free zone qualifying income, tax groups, interest limitation,
loss relief, foreign tax credits or transfer pricing — all of which are listed
as exclusions on the page and in `/terms/`.

**Verify these parameters against current Federal Tax Authority guidance before
each release.** They were correct as published at the time of writing, but tax
law changes and this repository is not the authority.

---

## Before going live

Content placeholders that must be replaced with real values:

- [x] `SITE.phoneDisplay` / `SITE.phoneHref` in `src/consts.ts` — the real number
- [x] `SITE.address` — "Dubai, United Arab Emirates", no street address (owner's decision)
- [x] `SITE.email` — `mansur@numaratech.me`, forwarded by Cloudflare Email Routing to the owner's mailbox (see LAUNCH.md §12)
- [x] The address, written once in `site.config.mjs` — `https://numaratech.me`
- [x] The forms — sent by the site itself, with nothing to sign up for (see "The
      forms" above)
- [x] Cloudflare **build command** — `npm run build`, so a failed check stops the
      deploy and the last good version stays live
- [x] `CALCULATOR.url` in `src/consts.ts` — the Base44 build, corrected and
      checked on 19 December 2026
- [ ] **Legal review of `/privacy/` and `/terms/`**, and the `updated` date in
      each. These now describe a *licensed practice*, which raises the stakes:
      the advice disclaimer, the engagement-letter language and the statement
      that we are not your statutory auditor all need a professional read. They
      are drafted to be accurate about how the site behaves, but no lawyer has
      seen them.
- [x] The `/advisory/` lists match what the practice is licensed and staffed to
      deliver (Economic Substance was removed on 12 October 2026)
- [x] The illustrative figures are labelled where they appear, inside the picture
      itself, and describe no real entity
- [x] A share image for every page, drawn at build time (`src/pages/og/`)

## Note on the brand source

`BRAND.md` was not present in the `numaratech-brand` skill folder when this site
was built — only `SKILL.md` synced, and a filesystem-wide search found no copy.
The Notion "Numaratech brand guide" page and the "Numaratech Stamp / Sign" page
are both blank, and Drive has nothing either.

So the rules from `SKILL.md` were applied in full — spelling, no
rounding/shadows/gradients/cards, the 16px input floor, `tabular-nums` figures,
one solid navy element per view, print as a first-class output — but these were
**derived rather than taken from the brand document**:

- the navy and teal hex values
- the type stack (Inter + JetBrains Mono)
- the spacing and type scales
- the specific print measurements that `SKILL.md` §7 refers to but does not
  reproduce

Reconcile the token block in `src/styles/global.css` against `BRAND.md` when it
exists. Because every colour literal is confined to that one block, swapping the
palette is a single edit. The two unavoidable exceptions are the `theme-color`
meta tag in `src/layouts/Base.astro` (a meta tag cannot read a custom property)
and `public/favicon.svg` (a standalone file) — both are commented as such.
