# NUMARATECH landing page

A single, mobile-first page that turns ad and search traffic into WhatsApp
chats, booked calls and checklist leads. Plain HTML, CSS and JavaScript: no
framework and no build step. It is separate from the Astro site in this repo,
which never builds or deploys it.

```
landing/
  site/              <- the folder you publish, and nothing else
    index.html       page, SEO tags, structured data, form endpoint
    assets/config.js Calendly, GA4 and Google Ads settings
    assets/main.js   behaviour (no settings in here)
    assets/styles.css brand tokens copied from src/styles/global.css
    assets/fonts/    self-hosted Inter and JetBrains Mono
    _headers         security and cache headers for Cloudflare Pages
    .htaccess        the same for Hostinger
    robots.txt, sitemap.xml, favicon.svg
  apps-script.gs     optional Google Sheets receiver for the form
  README.md          this file
```

## Before it goes live

The page works as it stands: every button opens WhatsApp, and the form, until
it has an endpoint, opens WhatsApp with the visitor's details filled in. Each
item below switches something on.

1. **Form endpoint**, in `site/index.html`, the form's `action="…"`. Pick one:
   - **Formspree** (simplest). Create a form at formspree.io with
     mansur@numaratech.me as the recipient, copy its endpoint
     (`https://formspree.io/f/xxxxxxxx`) into `action`. The free plan has a
     monthly cap; check it against your expected volume.
   - **Google Sheets** (free, unlimited). Follow the steps at the top of
     `apps-script.gs`, then put the web app URL (`…/exec`) into `action`. The
     page detects which one you used, and the privacy text changes to name it.
2. **Booking**, in `site/assets/config.js`: your Calendly link. Until then,
   "Book a call" opens WhatsApp with a booking message. The campaign tags are
   passed to Calendly, so a booked call can be traced to its ad.
3. **Tracking**, in `site/assets/config.js`: the GA4 measurement ID, the
   Google Ads tag ID and the conversion labels. See "Tracking" below.
4. **Address.** The page assumes it lives at `https://go.numaratech.me/`. If
   not, change that address in `index.html` (canonical, `og:url`, and the
   WebPage `@id` and `url` in the JSON-LD), `robots.txt` and `sitemap.xml`.

After any edit to a CSS or JS file, change `?v=1` to `?v=2` where
`index.html` loads it, so returning visitors get the new file.

## Deploy

### Cloudflare Pages (recommended: free, and numaratech.me is already there)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git →
   `mansurften-cmd/Numaratech`.
2. Production branch `main`. Framework preset **None**. Build command:
   **leave empty** (if the form insists on one, enter `exit 0`). Build output
   directory: **`landing/site`**.
3. Settings → Build → Build watch paths: include `landing/*` only, so edits
   to the main site do not redeploy this page.
4. Custom domains → Set up a custom domain → `go.numaratech.me`. Cloudflare
   adds the DNS record and the certificate.
5. Check: `https://go.numaratech.me/` loads, and its response headers include
   `Content-Security-Policy`. Preview addresses (`*.pages.dev`) send
   `noindex`, so only the real address is indexed.

### Hostinger

Only if you have a Hostinger hosting plan; the domain purchase alone does not
include hosting.

1. hPanel → Websites → add `go.numaratech.me` as a subdomain or website.
2. Hostinger shows an IP address for it. numaratech.me's DNS is on
   Cloudflare, so add the record **in Cloudflare**: DNS → Add record → `A`,
   name `go`, that IP.
3. Upload the **contents** of `landing/site/` (not the folder itself) to the
   subdomain's `public_html` with the File Manager, including `.htaccess`.
   Turn on hidden files in the File Manager to see it.
4. hPanel → Security → SSL: install the free certificate.

## Tracking

Nothing loads, and no cookie is set, until a visitor accepts. With no IDs in
`config.js` there is no consent bar and no Google request at all.

| Event (GA4) | Fired when | Ads conversion label |
|---|---|---|
| `generate_lead` | checklist form submitted | `adsLabels.lead` |
| `whatsapp_click` | any WhatsApp button (`link_location` says which) | `adsLabels.whatsapp` |
| `booking_click` | any "Book a call" button | `adsLabels.booking` |
| `phone_click` | the phone number in the footer | `adsLabels.phone` |
| `readiness_click` | "Check your readiness" | none |

In GA4, mark `generate_lead`, `whatsapp_click` and `booking_click` as key
events. In Google Ads, create one conversion action per label.

Every form submission carries `utm_source`, `utm_medium`, `utm_campaign`,
`utm_term`, `utm_content`, `gclid`, the first page address of the visit and
the referrer, in hidden fields. They are kept in the tab's session storage, so
the tags survive a reload; there is no cookie.

## Privacy

The page has its own privacy note in the footer, describing exactly what this
page does, and links to the full notice at numaratech.me/privacy/. The main
site sets no tracking cookies and has no analytics; this page can, with
consent. If you switch on GA4 or Ads, the note's analytics sentence appears by
itself. If you change what the page collects, change the note in the same
edit.

## Where the facts come from

Keep these in step with the main site; it is the source.

| On the page | Source | As at |
|---|---|---|
| Fees | `src/fees.ts`, /fees/ | approved by the owner |
| 19 clients, 5 / 7 / 3 / 10 | `src/track-record.ts` | 30 November 2026 |
| Case studies | `src/case-studies.ts` | October 2026 |
| E-invoicing dates | Ministerial Decision 244 of 2025, as amended by Ministerial Decision 66 of 2026 | rechecked 14 December 2026 |
| Licence | `src/consts.ts` (`SITE.licence`) | |

Two rules from the main site apply here too. Filing is described as
submission "through your own EmaraTax account", never as acting as a
registered tax agent. Partner firms are never named.

## Arabic, later

The layout uses logical CSS properties (`margin-inline`, `inset-inline`,
`border-inline-start`) throughout, so it mirrors correctly under `dir="rtl"`,
and the arrows already flip. To add Arabic: copy `index.html` to
`ar/index.html`, set `<html lang="ar" dir="rtl">`, translate the text,
self-host an Arabic font in `assets/fonts/`, and add `hreflang` links between
the two pages. Use the licensed Arabic legal name from the brand guide, never
a transliteration.

## Checked on 14 December 2026

- Lighthouse, mobile: performance 99, accessibility 100, best practices 100,
  SEO 100. Desktop: 100 on all four.
- html-validate: no errors.
- 48 browser checks under the page's own Content-Security-Policy:
  - countdown, UTM capture and the Formspree, Sheets, server-error and
    honeypot paths;
  - the WhatsApp fallback and the consent flow, with nothing loading from
    Google before Accept;
  - the Calendly hand-off, the sticky bar and one solid navy element per view;
  - no overflow at 320 px, 390 px and 1366 px, and every button working with
    JavaScript off.
