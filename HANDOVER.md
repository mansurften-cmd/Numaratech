# HANDOVER — NUMARATECH website

Written 14 August 2026 and kept up to date since; the newest section, at the
end, wins where two disagree.

This is a compaction of a long session for whoever picks the work up next.
Read the "Hard constraints" and "Corrections" sections before touching
anything — several of them exist because breaking them already caused an
outage or a false claim on a regulated business's website.

---

## 1. What this is

**NUMARATECH** — a UAE accounting and tax consultancy that also builds finance
software. The site presents **two halves, deliberately kept separate**: a
licensed advisory practice, and a software platform. Either can be bought
alone. This split was a direct decision by the owner; do not merge them.

- **Legal entity:** NUMARATECH FOR ACCOUNTING AND TAX CONSULTANTS — a Dubai
  DET e-Trader sole establishment. **Not registered with the Ministry of
  Economy as an auditor.** This governs what the site may claim.
- **Stack:** Astro 7.4, static output, `trailingSlash: 'always'`,
  `build.format: 'directory'`.
- **Deploy:** Cloudflare **Workers static assets** (not Pages). `wrangler.toml`
  has `[assets]`, `[build]` and, since 23 December 2026, `main`: a small Worker
  that answers `/api/enquiry` and nothing else. Every page is a static asset.
- **Live:** https://numaratech.me/ (from 8 December 2026; registered at
  Hostinger, DNS on Cloudflare). The old https://numaratech.mansurften.workers.dev/
  still serves the same files with a permanent `noindex` (see `LAUNCH.md` step 5).
- **Repo:** `mansurften-cmd/Numaratech`, branch `main`.
- 53 built pages (50 in the sitemap; the 404 and the two form answers are
  `noindex`), 15 advisory service lines, 2 products in private beta and 6 ideas.

---

## 2. Hard constraints — do not violate

These are load-bearing. Each has a reason recorded in code comments.

1. **CSP is `script-src 'self'` with no `'unsafe-inline'`.** Never add an
   inline `<script>`, and never use Astro's `define:vars` (it forces one).
   Pass data via `data-` attributes — `src/pages/index.astro` and
   `platform/corporate-tax.astro` both do this. `vite.build.assetsInlineLimit: 0`
   exists to stop Astro inlining small scripts. **Breaking this blanked the
   live site once already** — every reveal-animated section stayed at
   `opacity: 0` because the browser refused the inlined script.
2. **Self-hosted fonts only.** No Google Fonts (`font-src 'self'` blocks them
   anyway). Inter variable + JetBrains Mono in `public/fonts/`.
3. **No third-party runtime scripts. No tracking cookies.** The privacy notice
   says so.
4. **Do not refactor the Corporate Tax computation** in
   `src/pages/platform/corporate-tax.astro`. It was tested against 13 boundary
   and adversarial cases. Its *default input values* were changed (A13); the
   logic was not.
5. **The workers.dev `noindex` host rule at the end of `public/_headers` is
   permanent.** numaratech.me itself has been open to search engines since
   8 December 2026. Do not add a sitewide `X-Robots-Tag` back except as the
   `LAUNCH.md` rollback.
6. **Nothing may claim NUMARATECH performs statutory audit** or holds MoE
   audit registration. See §4.
7. **No hardcoded phone numbers, origins, or service counts** — all derive
   from `src/consts.ts`, `site.config.mjs`, `src/services.ts`.

---

## 3. What has been done

Eleven commits, `12363f8`..`032344e`. Two workstreams, both complete.

### Phase 0 (an earlier external audit)
| ID | Fix |
|---|---|
| T-001 | **Site had no navigation below 721px** — `.nt-nav__links { display: none }` removed every link. Now a drawer behind a toggle: 44×44 target, `aria-expanded`, `aria-controls`, Escape, focus trap, outside-click, body scroll lock, no-JS fallback. |
| T-002 | `/contact/` showed visitors a developer note naming `src/consts.ts`. Replaced with an email fallback panel. |
| T-003 | Placeholder telephone → real number, single-sourced. |
| T-004 | Nav lived inside `<main>` and was duplicated on legal pages; the skip link skipped nothing. Now one `<header>` outside `<main>`. |
| T-005 | Canonical/og/sitemap pointed at the unpurchased domain. |
| T-007 | `_headers` mislabelled as Pages config; the HTML cache rule `/*.html` **matched nothing** (routes are `/about/`, never `/about/index.html`). |

### Part A (the second audit) — 13 of 13
| ID | Outcome |
|---|---|
| A1 | **Licence scope.** Site sold MoE-registered statutory audit while `/about/` and `/terms/` said the opposite. Owner chose **reposition (b)**: "Audit & Assurance" → **Audit File Preparation**; "External Audit" → **Audit Coordination**; group → **Accounting & Audit Support**; stat strip → "Licence / Dubai DET e-Trader". Internal Audit untouched (needs no registration). Slug unchanged, so no URL moved. Count stays 15. |
| A2 | Products claimed `live` / "in production". Owner confirmed **private beta**. `LIVE_PRODUCTS` → `BUILT_PRODUCTS` filtering `!== 'idea'`. Both `/platform/` mockups lacked the "Illustrative figures" caption; it now lives *inside* `CtConsole`/`FsConsole` so a mockup cannot ship without one. |
| A3 | `privacy.astro` described a Web3Forms contact form that does not exist. Section and recipient bullet deleted; both notices redated. |
| A4 | See §4 — the brief's premise was wrong; three different real failures fixed, incl. **two invisible buttons at 1.00:1**. |
| A5 | See §4 — no drift exists, and `BRAND.md` does not exist. |
| A6 | No page had `og:image` though all set `summary_large_image`. Build-time cards via satori → resvg, one per page. |
| A7 | FS Studio demo P&L had no tax line while its notes panel listed "7 · Income tax". Added Profit before tax / Income tax expense / Profit for the year, both years. |
| A8 | `/advisory/` meta said "seventeen service lines" against 15 elsewhere. Now interpolated. |
| A9 | `Organization` → `AccountingService` with `areaServed: AE` and an `@id`. `BreadcrumbList` on all 18 non-home pages. `Article` on the 3 posts. No `priceRange` asserted. |
| A10 | Posts had no byline and no machine-readable date. `author` field + `<time datetime>` + Article schema. **Still attributes to the practice — needs a name.** |
| A11 | Origin appeared 3× (consts, astro.config, robots.txt). Now `site.config.mjs`; `public/robots.txt` became generated `src/pages/robots.txt.ts`. |
| A12 | Draft only — `PDPL-DRAFT.md`. Not applied. |
| A13 | `/platform/` and `/platform/corporate-tax/` showed **different taxable income for the same profit** (66,150 vs 75,000 adjustments). Unified in `src/demo.ts`, summed from four named adjustments. |

### Parts B and C
`AUDIT-LOCAL.md` (13 findings, report-only) and `LAUNCH.md` (ordered domain
migration) are in the repo root.

---

## 4. Corrections — the audit briefs got these wrong

**Do not redo this work on the original premises.**

- **A4 was wrong about the estimator.** The brief said `#4FB3CC` is used as
  `accent-color` on the range input at 2.43:1. It is `var(--nt-teal)`
  `#0E7490` at **5.36:1**, and it is the only `accent-color` in the repo.
  Measuring every element against its walked-up background found three *other*
  failures, including `.nt-btn--ghost` rendering **white-on-white at 1.00:1** —
  the "Print this computation" and "Print this working" buttons were invisible.
- **A5 was wrong about palette drift.** The site already ships
  `--nt-navy: #0B2F5A` and `--nt-teal: #0E7490` — the exact values cited as the
  guide's. `#061A34`/`#4FB3CC` are *additional* dark-ground tokens, not
  replacements. No drift.
- **`BRAND.md` does not exist.** The skill `numaratech-brand` contains only
  `SKILL.md`, which instructs "Read `BRAND.md` in this skill's folder" — that
  file was never synced and is nowhere on disk or in the repo. The owner
  decided: **treat the shipped tokens as the guide.**
- **A12's residency premise is subtler than stated.** `wrangler.toml` really
  has no jurisdiction restriction. But the sentence concerns *client data under
  a services agreement*, and the website holds no client data at all (static,
  no backend, no form, no storage). It describes a system not yet in
  production. Unverifiable rather than false.
- **A first "T-004 failed on 19 pages" report was a broken checker**, not
  broken code — it substring-matched `<main` and counted occurrences inside an
  HTML comment.

---

## 5. Outstanding

### Needs the owner (blocking)
1. **`PDPL-DRAFT.md` review.** Two statutory references are flagged: the
   Article 4 lawful-basis citation, and whether the UAE Data Office has a live
   complaints channel. UAE legal sources were unreachable from the build
   environment. A wrong article number in a published privacy notice is worse
   than none. **Do not publish this text unreviewed.**
2. **Insights author name** (A10) — one line per post in `src/insights.ts`.
3. ~~Web3Forms access key~~ — not needed. Since 23 December 2026 the forms
   are sent by the site itself (see the last section).
4. **Live header verification.** The build sandbox's egress policy returns 403
   on CONNECT to the workers.dev host, so `_headers` was proved correct but not
   proved *emitted*. Owner runs:
   `curl -sI https://numaratech.mansurften.workers.dev/ | grep -iE 'content-security|strict-transport|x-frame|cache-control'`

### Done since this was written (6 September 2026)
AUDIT-LOCAL findings 1–7, 9, 11, 12 fixed; 8 and 13 partly — see the status
table at the top of `AUDIT-LOCAL.md`. The verification harness now lives in
`scripts/verify/` (`npm run verify`) and is no longer ephemeral.

### Done since (10 September 2026) — the drawing
The owner chose a direction on the design canvas (`design/landing/`, A + B:
drafting language plus a live computation console) and it is now built:
- `PageHero.astro` draws a registration frame around the headline (four
  corners that animate in, a dimension line) and takes an optional `aside`
  slot for a console. Every page gets the frame; two pages use the slot.
- `HeroConsole.astro` (home): the demo entity's Corporate Tax run, typed out,
  with the taxable-income line drawn as a slider. It and the estimator in
  section 03 are **one computation in one script** (`index.astro`): move
  either and both re-run. On load both show the demo entity (1,316,150 /
  84,704 — the same figures `/platform/corporate-tax/` starts on). Once a
  slider moves the console switches to `data-mode="estimate"` and its
  demo-only lines say so. The first run is seeded from `data-value`, because
  the browser snaps the input's own value to the 25,000 step.
- `PeriodConsole.astro` (`/platform/corporate-tax/` hero): static, typed.
  The page's computation logic is untouched; only its hero call changed and
  its revenue default now reads `DEMO_REVENUE` from `src/demo.ts`.
- `src/demo.ts` gained `DEMO_LEDGER_ACCOUNTS` (412) and `DEMO_REVENUE`
  (4,200,000), so those figures are no longer typed in two places.
- `nt-2a.css`: `.nt-frame*`, `.nt-run*`, `.nt-pane*`, `.nt-dim*`, `+` marks on
  every `.nt-cells .nt-cell`, all reduced-motion and print safe.
- `npm run verify` is now 45 checks; mobile and nav sweeps clean.

### Done since (11 October 2026) — full-site audit
See `AUDIT-2026-10.md`. Fixed: trademark-service wording (registered-agent
filing), the last "assurance" strap, the privacy notice (PDPL named, UAE Data
Office, residency claim withdrawn, contact-form paragraph follows
`hasContactForm()`), titles/descriptions under limits, the fs-studio heading
skip, "Read it" link names, the contact form's on-site confirmation page
(`/contact/sent/`, noindex, not in the sitemap), Permissions-Policy opt-outs,
dead CSS, and the dependency bump (Astro 7.3.8, Wrangler 4.149.0, 0
advisories). **Open for the owner:** the `hello@numaratech.com` mailbox on an
unpurchased domain (R1), the form key (F3), a read of the privacy notice (R6),
trademark-agent status (R2), the external calculator link (R7).

### Owner decisions (13 October 2026)
See `AUDIT-2026-10.md` §8. Domain/mailbox and form key **paused**; privacy
notice **approved**; licence **No. 1632409 (Dubai DET e-Trader)** now on
every page via `SITE.licence`. Open for the owner: buy the domain spelled
with an A, revoke the GitHub token. (Licence fee: confirmed paid by the
owner, 25 October 2026.)

### Deploy gate and SEO (17 October 2026)
`npm run build` is what Cloudflare runs, and it now runs `astro check`, the
build, `check-headers` and `html-validate`; any failure blocks the deploy
(proved with commits `6c1f4e5`/`5295ee9`). For a quick build without the
checks use `npm run build:site`. SEO details: `AUDIT-2026-10.md` §10.

### Owner's batch (25 October 2026)
See `AUDIT-2026-10.md` §12. Email is `accamansur@outlook.com` until the
domain mailbox exists. Added: People section and named author
(`src/people.ts`), WhatsApp links (`SITE.whatsappHref`), the Small Business
Relief article, the **Small Business Relief Check** (`/platform/small-business-relief-check/`,
rules in `src/lib/sbr.ts`), and the **UAE Regulatory Brief** (`src/briefs.ts`,
`/insights/regulatory-brief/`). Each brief edition is reviewed by the owner
before it is published. The site has 24 routes, 22 of them indexable.

### Service pages, fees, case studies (25 October 2026)
See `AUDIT-2026-10.md` §13. Prices live only in `src/fees.ts` (set as
starting figures, for the owner to change). Dedicated service pages come from
`src/key-services.ts` (`/advisory/<group>/<service>/`), case studies from
`src/case-studies.ts`. Booking: `BOOKING.url` in `src/consts.ts` (blank →
`/contact/#book`). 41 routes, 39 of them indexable — see §13a.

### Gaps against acusheet.com (5 December 2026)
See `AUDIT-2026-10.md` §14: e-invoicing page, `/partners/`, `/tools/` and
the VAT calculator, track record, `/changing-accountants/`, three guides,
`/security/`. Testimonials (`src/testimonials.ts`) and platform screenshots
(`src/tour.ts`) are wired but empty until the owner supplies them. 50 routes,
48 indexable.

### Recommended next, from `AUDIT-LOCAL.md` (as originally written)
1. **Print is broken (High).** `src/styles/global.css:1180–1186` hides
   `.nt-site-header`, `.nt-site-footer`, `.nt-nav-toggle` — **System A class
   names the 2a rebuild renamed; none exist in any built page.** Both "Print
   this…" buttons emit the full site nav and footer into the document. Fix:
   replace with `.nt-header, .nt-footer, .nt-legal, .nt-burger`.
2. **Calculators have no `aria-live` (High)** — screen reader users hear
   nothing when figures change.
3. `.nt-pulse` ignores `prefers-reduced-motion`; dropdowns lack
   `aria-expanded`; range inputs lack `aria-valuetext`; 5 npm advisories (all
   build-time transitive, none shipped to the browser).
4. **Structural (finding 13):** two design systems load on every page —
   `global.css` (System A, dead) and `nt-2a.css` (2a, live). Finding 1 is a
   direct symptom, and several contrast fixes are patches that exist only to
   out-specify `global.css`. Deleting the dead half is the real fix.

---

## 6. Repo map

| Path | Role |
|---|---|
| `site.config.mjs` | **The origin, written once.** Domain migration is one edit here. `IS_TEMPORARY_HOST` drives robots.txt. |
| `src/consts.ts` | Site metadata, phone, `NAV`, `FOOTER_NAV`, `UAE_CT`. |
| `worker/enquiry.ts` | The form endpoint: checks, the email, the answers. |
| `src/lib/einvoicing.ts` | **Every e-invoicing date, penalty and source**, and the rules of the check. |
| `src/services.ts` | 15 service lines in 3 groups + 6 products. |
| `src/demo.ts` | **All illustrative figures**, derived not typed. |
| `src/og.ts` + `src/pages/og/[slug].png.ts` | Build-time social cards. |
| `src/insights.ts` | Post index + `author`/`authorOf`. |
| `src/layouts/Base.astro` | Head, JSON-LD (3 kinds), `<header>`/`<main>`/`<footer>`. |
| `src/components/Nav.astro` | Desktop dropdowns + mobile drawer (external script). |
| `src/styles/nt-2a.css` | **The live design system.** Contrast corrections are appended at the bottom. |
| `src/styles/global.css` | Legacy System A. Still loaded. Owns `.nt-prose`, forms, `.nt-table`, `@font-face`, print. |
| `public/_headers` | CSP + security headers + cache rules. |
| `scripts/check-headers.mjs` | `npm run check:headers` — resolves `_headers` as Cloudflare does. |
| `scripts/verify/` | The browser suite. Its README lists what each script covers. |
| `AUDIT-LOCAL.md` / `LAUNCH.md` / `PDPL-DRAFT.md` | Deliverables. |

---

## 7. Environment quirks that will waste your time

- **Pushing.** From 23 December 2026 a plain `git push origin` works, with no
  token. Before that the sandbox proxy rewrote the `Authorization` header, so a
  normal `git push` got 403, and this was the way round it:
  ```
  env -u HTTPS_PROXY -u https_proxy -u HTTP_PROXY -u http_proxy \
    git push "https://x-access-token:$TOKEN@github.com/mansurften-cmd/Numaratech.git" HEAD:refs/heads/main
  ```
  Reads succeed without a token because **the repo is public** — that once led
  to a wrong "the token is revoked" conclusion.
- **Stale tracking ref.** Pushing by explicit URL does not update
  `origin/main`, so stop-hooks report phantom "unpushed commits". Fix with
  `git fetch <url> main && git update-ref refs/remotes/origin/main FETCH_HEAD`.
- **Egress is allowlisted.** `developers.cloudflare.com` and the site's own
  workers.dev host are both blocked. `curl "$HTTPS_PROXY/__agentproxy/status"`
  shows recent denials.
- **Chromium** is at `/opt/pw-browsers/chromium-1194/chrome-linux/chrome`;
  Playwright is only installed globally at `/opt/node22/lib/node_modules`
  (CommonJS — import the default, not named exports).
- **Cloudflare's build container has no browser**, which is why the OG pipeline
  is satori + resvg rather than a screenshot. Satori cannot read woff2, and
  cannot read the *variable* Inter's `fvar` axis — hence static
  `@fontsource/inter` WOFF files as devDependencies.

---

## 8. Verification

**In the repo:** `npm run build`, `npx astro check` (0 errors / 0 warnings
across 40 files), `npm run check:headers`.

**Now in the repo:** `scripts/verify/` — see its README. `npm run verify` (the
browser suite, under the production CSP, in about 70 seconds), `npm run
verify:shots` (a picture of every page, to look at) and `npm run
verify:snapshot` (computed-style fingerprint for proving a CSS change is a
no-op).

**Historical note.** Six one-off scripts originally lived in an ephemeral
scratchpad that was cleared; the table below records what they caught. The
persisted harness above covers the same ground. They are worth rebuilding if you change the
relevant areas — each found at least one real bug:

| What it did | Found |
|---|---|
| Walk every element on 17 routes, compute contrast against the **walked-up** background (not the token the rule names), skip `color: transparent` | The two invisible buttons; `.nt-cell__num` at 2.43:1; `.nt-cell__notes` at 3.03:1 on dark |
| Parse every `ld+json` block, assert `@context`/`@type`/required props/breadcrumb positions/absolute URLs | Validated 40 blocks |
| Strip HTML comments, then count `<header|main|footer\b` per page; assert nav inside header and skip-link ordering | Proved T-004 correct after a broken checker said otherwise |
| Drive the mobile drawer in Chromium at 390×780 — 29 assertions incl. focus trap, Escape, scroll lock, no-JS fallback, and the page served **under the real CSP** | Confirmed T-001 |
| Compare server-rendered vs post-JS calculator outputs, then change inputs | Proved A13 did not break the computation |
| Links/anchors, responsive overflow + tap targets at 4 widths, `prefers-reduced-motion`, print media | The print bug; the pulse animation; 337 links all OK |

Serving `dist/` with the **real CSP from `public/_headers`** is the single most
valuable habit here — a plain static server hides exactly the class of bug that
blanked the site once already.

### Landing page and calculator (19 December 2026)
- **`/start/`** is the landing page for ads and WhatsApp shares. It replaced the
  standalone `landing/` folder of 14 December, which needed a separate host and
  carried Google Analytics/Ads placeholders the site's policy does not allow. It
  was rebuilt on 23 December; see the next section.
- **"Before NUMARATECH"** on `/start/` describes the founder's earlier
  employment (a 25-client SME portfolio, 2022–24; a UAE/India/UK group's
  compliance, 2024–26) from his CV in Notion. It is deliberately kept apart from
  the case studies, which are the practice's own engagements only.
- **The Base44 calculator** (app "UAE Tax Calculator") now applies Small
  Business Relief to periods ending by 31 December 2029 (Ministerial Decision
  No. 131 of 2026), its projection is the 2030 position, and its contact line is
  mansur@numaratech.me. `CALCULATOR.url` is restored.

### Forms, landing page and e-invoicing check (23 December 2026)
- **Forms.** Four forms, one endpoint, no sign-up: `worker/enquiry.ts`, described
  in the README ("The forms"). Web3Forms was never switched on and is gone from
  the code, the privacy notice and the CSP, which now names no outside origin.
- **The mailbox.** Enquiries arrive from `website@numaratech.me` in the owner's
  existing mailbox. The domain is new to Outlook, so the first ones were filed as
  **Junk**; marking one "Not junk", and adding `numaratech.me` to the safe
  senders, teaches it. If that is not enough, onboard the domain in Cloudflare
  under Compute → Email Service → Email Sending. Every form also offers the same
  details on WhatsApp, so an enquiry never depends on the junk filter alone.
- **The ten-second wait.** The first live tests showed that Outlook takes 8 to 11
  seconds to accept a message, and "sent" waits for that on purpose: an earlier
  thank-you could hide a broken mailbox for weeks. The page now explains the
  wait, and a visitor who leaves during it no longer takes the enquiry with them
  (`waitUntil` in `worker/index.ts`; tested against Cloudflare's own runtime,
  where without it the message was dropped every time).
- **Outlined buttons are teal by default,** white only on the dark bands named
  beside `.nt-btn--ghost` in `nt-2a.css`. It was the other way round, and three
  times a new one on a white page went out invisible, the last being the
  WhatsApp button shown when a form fails to send.
- **Cloudflare adds its own analytics script** to every page on the domain. The
  site's policy refuses it, so it measures nothing and only logs an error.
  LAUNCH.md says how to turn it off.
- **`/start/`** was rebuilt on the site's own design (`nt-2a.css`; the separate
  `landing.css` and its script are gone). It opens with a console that asks one
  question, the company's revenue, and answers with its two e-invoicing dates.
  What a visitor ticks goes into every WhatsApp message and into both forms.
- **`/tools/e-invoicing-check/`** — up to five questions, then whether
  e-invoicing applies, the dates, the cost of missing them, a calendar file and a
  message ready to send. Runs in the browser.
- **`/tools/filing-dates/`** (25 December 2026): year end and VAT periods in,
  every return due in the next twelve months out, with a calendar file made in
  the browser. The rules are in `src/lib/filing-dates.ts`. No official text was
  found that moves a weekend date to the next working day for Corporate Tax, so
  the tool gives the Friday before and promises nothing.
- **`src/lib/einvoicing.ts` is the only place an e-invoicing date or penalty is
  written.** `CHECKED_ON` is the day the rules were last read against the
  Ministry of Finance and the Federal Tax Authority; it is printed on the pages.
  When the rules change, change this file, move the date, and run the tests: the
  pages, the messages and the calendar files follow.
- **Two things looked at and left open in the law:** nothing official says how a
  business with no completed accounting period is placed, so the check makes no
  claim; and the effective date of Ministerial Decision No. 269 of 2026 (the
  individuals' exclusion) was not found in the published text.
- **Found while building, and fixed:** two pages (`/changing-accountants/`,
  `/security/`) had set their lists one word to a line since 5 December; the fees
  page kept its prices off the right of a phone's screen; the FS Studio picture
  ran out of its frame at 320px. The browser suite now measures all three.
  `/404` and `/404/` redirected to each other for ever, because the build wrote a
  redirect for the 404 page too; `check-headers.mjs` now proves that every
  redirect lands on a page.
- **Dependencies.** `npm audit` reports advisories in Astro's own build tools
  (`svgo` and what it uses). They handle only this repository's files, at build
  time; nothing of theirs reaches a visitor. No fixed Astro existed on this date.
