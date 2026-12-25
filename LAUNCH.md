# LAUNCH — moving to numaratech.me

Ordered. Each step says how to know it worked. Do not skip step 0.

**Progress, 8 December 2026.** `numaratech.me` was registered at Hostinger and
moved to Cloudflare (nameservers `ram` and `evelyn` `.ns.cloudflare.com`; the
zone went Active at about 09:30 UTC). Steps 1 to 7 and 9 are done. The owner
signed off the last two content items the same day (the external calculator
link is hidden until its Small Business Relief date is corrected; FS Studio
stays "private beta"), and the sitewide `X-Robots-Tag` came out, so
numaratech.me is open to search engines. Step 8's validators and step 10
(Search Console and listings) follow.

`www` is **not** a Worker custom domain. Cloudflare's docs for Workers say a
Worker on `numaratech.me` does not receive `www` requests, and a Redirect Rule
on a hostname that is itself a Worker custom domain did not fire here. So `www`
is a proxied `A` record to the placeholder `192.0.2.0`, and the "Redirect from
WWW to root" rule (301, query string preserved) catches every request first.

> **The rule must match on `https://www.*` only** ("Wildcard pattern", or a
> custom filter `http.host eq "www.numaratech.me"`). Set to "All incoming
> requests", its `wildcard_replace(http.request.full_uri, "https://www.*",
> "https://${1}")` also ran on the apex, found nothing to replace and
> redirected every numaratech.me page to itself: a redirect loop that took the
> site down for roughly fifteen minutes on 8 December 2026. After any change to
> the rule, check `curl -sI https://numaratech.me/` returns `200`.

**Live check, 8 December 2026 (step 7).** Both `numaratech.me` and
`www.numaratech.me` serve the site over HTTPS with all seven security headers,
the workers.dev address adds its own `X-Robots-Tag: noindex`, `robots.txt`
reads `Allow: /`, and the sitemap lists 48 addresses, all on numaratech.me. The
same check found that `_headers` overrides were being *joined* to the sitewide
`Cache-Control` rather than replacing it; fixed with `! Cache-Control` detaches,
and `check-headers.mjs` now models Cloudflare's joining so it cannot recur.

Before the move the site was **deliberately unindexable**: `robots.txt`
disallowed everything and `_headers` sent `X-Robots-Tag: noindex, nofollow`.
That was correct while the real domain did not exist — see step 5 for why
removing it early is the expensive mistake.

> **Hostinger lesson.** The nameservers were first entered as
> `*.ns.cloudfare.com` (no "l"). That host is a redirect to Cloudflare's home
> page, not a DNS server, so the zone could never have gone Active and the
> domain would have stopped resolving. Copy nameservers, never retype them.
> Cloudflare also imported Hostinger's parking A record (`2.57.91.91`) and a
> `www` CNAME; they had to be deleted before the Worker custom domain would
> attach.

---

## 0. Before you start

- [ ] `git pull origin main` — work from the current tree.
- [ ] `npm run build && npm run check:headers` — both clean before you change anything.
- [ ] Decide the canonical host: **apex** (`numaratech.me`) or **www**. This
      document assumes apex, with `www` redirecting to it. Changing your mind
      later means redoing steps 4 and 9.

---

## 1. Purchase and DNS

- [x] Register `numaratech.me` (Hostinger, 8 December 2026).
- [x] Add the zone in Cloudflare and move the nameservers at the registrar.
- [x] Wait for the zone to show **Active** in the Cloudflare dashboard.

**Verify:** `dig +short NS numaratech.me` returns Cloudflare nameservers.

---

## 2. Workers custom domain

- [ ] Cloudflare dashboard → Workers & Pages → `numaratech` → Settings
      → Domains & Routes → **Add** → Custom domain → `numaratech.me`.
- [x] ~~Add `www.numaratech.me` as a second custom domain~~ — do **not**; see
      the note at the top. `www` is a proxied `A` record to `192.0.2.0`.
- [ ] Wait for the certificate to issue.

**Verify:** `curl -sI https://numaratech.me/` returns `200`, and the response
body is the site rather than a Cloudflare error page.

> Custom domains on Workers issue their own certificate and route directly to
> the Worker. Do not add a separate DNS record by hand — the custom domain
> creates it.

---

## 3. Flip the origin — one edit

- [x] In `site.config.mjs`, change `SITE_ORIGIN` to `https://numaratech.me`.

That is the whole change. `astro.config.mjs`, `src/consts.ts` (`SITE.url`) and
`src/pages/robots.txt.ts` all import it, so canonicals, `og:url`, `og:image`,
every sitemap `<loc>` and the JSON-LD `url` follow, and `IS_TEMPORARY_HOST`
flips `robots.txt` from `Disallow: /` to `Allow: /` on its own.

**Verify locally before pushing:**

```
npm run build
grep -r "workers.dev" dist/ | grep -v "^Binary"   # must return nothing
cat dist/robots.txt                                # must say Allow: /
grep -o '<link rel="canonical"[^>]*>' dist/about/index.html
```

This exact sequence was rehearsed on 14 August 2026 and all four outputs were
correct.

---

## 4. Remove the pre-launch indexing block

- [ ] `robots.txt` — nothing to do. Step 3 already switched it. Confirm
      `dist/robots.txt` reads `Allow: /`.
- [x] `public/_headers` — delete these two lines from the `/*` block (done
      8 December 2026):

```
  # Temporary host — see public/robots.txt. Remove on launch to the real domain.
  X-Robots-Tag: noindex, nofollow
```

- [ ] Leave every other header exactly as it is.

**Verify:** `npm run build && npm run check:headers` still passes, and
`grep -i x-robots dist/_headers` returns nothing.

---

## 5. Keep the workers.dev origin permanently unindexable

**Do not skip this.** `numaratech.mansurften.workers.dev` keeps serving after
launch. If it is indexable it competes with the real domain for the same
content, and duplicate-content dilution is far harder to unpick than to
prevent.

**Done in the tree (8 December 2026):** `public/_headers` ends with a host rule,
`https://:worker.:subdomain.workers.dev/*` → `X-Robots-Tag: noindex`, which
applies only on workers.dev addresses (version previews included) and never on
numaratech.me. `scripts/check-headers.mjs` asserts it on every build. The
workers.dev address stays reachable, so links already shared keep working.

Further options, if wanted:

- [ ] **Disable the workers.dev route entirely** — dashboard → Worker →
      Settings → Domains & Routes → disable `workers.dev`. Nothing to
      maintain, nothing to leak.
- [x] Keep it reachable but unindexable with a host-only `_headers` rule (done).

**Verify:** `curl -sI https://numaratech.mansurften.workers.dev/` returns 404,
301, or a `noindex` header — not a plain 200.

---

## 6. Deploy

- [ ] Commit and push to `main`. Cloudflare builds and deploys automatically.
- [ ] Watch the build log to completion.

**Verify:** `curl -s https://numaratech.me/ | grep -o "<title>[^<]*"` shows
the real title.

---

## 7. Verify the headers on the live host

This is the check that could not be run from the build sandbox.

```
curl -sI https://numaratech.me/ | grep -iE \
  'content-security|strict-transport|x-content-type|x-frame|referrer|permissions|cross-origin|cache-control'
```

- [ ] Seven security headers present.
- [ ] **No** `X-Robots-Tag`.
- [ ] HTML shows `max-age=0, must-revalidate`.
- [ ] `curl -sI https://numaratech.me/_astro/<any-hashed-file>` shows `immutable`.
- [ ] Optionally run https://securityheaders.com against the domain.

---

## 8. Verify canonicals, sitemap and structured data

- [ ] `curl -s https://numaratech.me/sitemap.xml | grep -c "<loc>"` → **49** (48 at launch, plus /start/ from 19 December 2026).
- [ ] Every `<loc>` is `https://numaratech.me/...` with a trailing slash.
- [ ] `curl -s https://numaratech.me/about/ | grep canonical` → the apex, not workers.dev.
- [ ] Paste the homepage and one insight post into
      https://validator.schema.org — expect `AccountingService` on every page,
      `BreadcrumbList` on every non-home page, `Article` on the three posts.
- [ ] Re-run `node scripts/check-headers.mjs` against the built output.

---

## 9. Redirects

- [x] `www.numaratech.me` → `https://numaratech.me` (301). Cloudflare
      dashboard → Rules → Redirect Rules, template "Redirect from WWW to root",
      with "Preserve query string" ticked.
- [ ] If you kept the workers.dev route in step 5, 301 it to the apex.
- [ ] Check `public/_redirects` still holds the Client Portal 301s from the
      earlier build — those must survive the move.

**Verify:** `curl -sI https://www.numaratech.me/` → `301` with
`location: https://numaratech.me/`.

---

## 10. Search Console

Only now, once every URL the crawler can reach is the final one.

- [ ] Add `numaratech.me` as a **Domain** property (covers apex and www).
- [ ] Verify by DNS TXT — Cloudflare makes this a one-record change.
- [ ] Submit `https://numaratech.me/sitemap.xml`.
- [ ] Use the URL Inspection tool on the homepage → "Request indexing".
- [ ] Check Coverage after ~48 h: expect 49 valid, 0 "blocked by robots.txt".
- [ ] **Bing Webmaster Tools** → "Import from Google Search Console". One
      click; Bing also feeds DuckDuckGo, Yahoo and ChatGPT search.
- [ ] **Google Business Profile** → create it as a *service-area business*
      (Dubai / UAE). No street address is shown, which matches the site's
      "Dubai, United Arab Emirates" address. Use the exact legal name, the
      phone number and the website URL as they appear on the site.
- [ ] **LinkedIn company page** with the same name, phone and URL.
- [ ] Add the Business Profile and LinkedIn URLs to `SITE.sameAs` in
      `src/consts.ts`. They are emitted as schema.org `sameAs`, which is how
      search engines connect the site to those listings.
- [ ] https://search.google.com/test/rich-results on the home page and one
      advisory group page: expect *Organization/LocalBusiness*, *Breadcrumbs*
      and no errors.

---

## 11. Social cards

- [ ] https://developers.facebook.com/tools/debug/ → scrape `https://numaratech.me/`.
- [ ] https://www.linkedin.com/post-inspector/ → same.
- [ ] Expect a 1200×630 navy card with the wordmark and the page headline.

These could not be checked pre-launch: neither tool can reach a host that
returns `noindex` and `Disallow: /`.

---

## 12. Post-launch

- [x] Domain email (8 December 2026): Cloudflare Email Routing forwards
      `hello@numaratech.me` to the owner's existing mailbox (receive only).
      From 14 December 2026, at the owner's instruction, `SITE.email` is
      `mansur@numaratech.me`, forwarded the same way. The DNS holds Cloudflare's three
      MX records, one SPF record (`include:_spf.mx.cloudflare.net`; the
      Hostinger Reach SPF record was deleted, as a domain may have only one),
      the `cf2024-1._domainkey` DKIM key and the existing `_dmarc` record.
- [ ] **To send as the domain, add a mailbox, in this order.** Forwarding is
      receive only, so a reply goes out from whichever personal address it is
      written in. Zoho Mail Lite is the cheapest (AED 3.65 a month plus VAT, paid
      yearly; checked 25 December 2026).
      1. **First, keep the forms working.** In Cloudflare, onboard
         `numaratech.me` under Compute → Email Service → Email Sending, then send
         a test enquiry. The forms go out through Email Routing today. A mailbox
         needs the domain's MX records, and Email Routing cannot share them, so
         switching without this step stops every form from sending.
      2. Create the mailbox, then **replace** the MX and SPF records with its
         values. Do not add a second SPF record.
      3. Send another test enquiry. To have enquiries arrive in the new mailbox,
         verify its address and change it in both places in `wrangler.toml`
         (README, "The forms").
- [x] Forms (23 December 2026): sent by the site itself to the owner's mailbox,
      with nothing to sign up for. **Owner, once:** open the first "Website
      enquiry" in the Junk folder, mark it "Not junk", and add `numaratech.me` to
      the safe senders.
- [ ] **Owner, once:** Cloudflare adds its own analytics script to every page on
      the domain. The site's policy refuses it, so it measures nothing and only
      logs an error. Turn it off in the dashboard: Web Analytics → numaratech.me →
      Manage site → **Disable** → Update. (`Cache-Control: no-transform` would also
      stop it, but turns compression off: a 12 KB page would be sent as 58 KB.)
      Visit counts stay available under the domain's Analytics tab, with no
      script.
- [ ] Read `/privacy/` once — the `PDPL-DRAFT.md` revisions were applied on
      11 October 2026 (see `AUDIT-2026-10.md` R4–R6) and are published legal text.
- [ ] Work through `AUDIT-LOCAL.md`, starting with findings 1 and 2.
- [ ] Remove the `noindex` reminder comments in `src/consts.ts` and
      `site.config.mjs` once they no longer apply.

---

## Rollback

If anything is wrong after step 6, revert `SITE_ORIGIN` in `site.config.mjs`,
restore the `X-Robots-Tag` line in `public/_headers`, and push. The site
returns to the workers.dev origin, unindexed, in one deploy. Nothing else in
the tree depends on the domain.
