# Verification

Every check here exists because something went wrong once and reading the code
did not show it. They run against the built `dist/`, served **with the
production CSP** from `public/_headers`: a plain static server hides exactly
the class of bug that once blanked the live site (inline scripts refused by
`script-src 'self'`).

```
npm run build
npm run verify:serve &          # dist/ on :4322 with the real CSP
npm run verify                  # the browser suite, about 75 seconds
npm run verify:shots -- /tmp/shots   # then look at the pictures
```

- `ONLY='print|fees' npm run verify` prints only the results that match.
- `VERIFY_BASE=https://numaratech.me npm run verify` checks a deployed site. The
  forms are answered inside the test, so nothing is sent.
- Where Playwright is only installed globally, name it:
  `PLAYWRIGHT_PKG=/opt/node22/lib/node_modules/playwright npm run verify`.

| Script | What it is for |
|---|---|
| `verify.mjs` | Runs the three below together and exits 1 if anything fails. |
| `layout.mjs` | **Geometry.** Every page, as a phone and as a desktop, at 19 sizes from 320 to 1920px; then seventeen pages in use: questions answered, forms waiting, sent, not sent and sent with mistakes, every answer open, figures far longer than anyone's. Nothing off the screen, cut off, wider than its box or out of its frame; no table that has to be swiped; no text squeezed to a word a line; no two figures touching; headings clear of what follows; hyphenated words whole in headings and buttons; targets at least 24px; the menu's button or its one line of links. On the same visits: no console error, blocked script or failed request, no cookie, and nothing loaded from any other site. The pages in use are also read with axe-core and for contrast: until 23 December 2026 the WhatsApp button offered when a form fails to send was white on white, and only looking at the picture showed it. |
| `site.mjs` | **Everything else that must stay true.** axe-core (WCAG 2.2 AA) and contrast on every page; search tags, structured data and the sitemap; every internal link and anchor; curly quotes; print; menus with and without JavaScript; the headline drawing; reduced motion; the calculators and the rules behind them (Corporate Tax, VAT in whole fils, Small Business Relief at its edges); one source for every fee; and no layout shift on a slow phone. |
| `enquiry.mjs` | **From visitor to enquiry.** `/start/`, all four forms and the e-invoicing check, used the way a person uses them. The browser's posts are answered by the real `worker/enquiry.ts` with a pretend mailbox, so one test covers the whole trip from a tap to the finished email: empty, wrong, sent, refused, offline, too many, slow, never answered, and with JavaScript off. |
| `lib.mjs`, `reading.mjs`, `routes.mjs` | What they share: the browser and its waits, axe-core and contrast, and the list of pages. The suite fails if the list and `dist/` differ. |
| `shots.mjs <folder> [route …]` | A full-length picture of every page, as a phone and as a desktop. The suite proves what someone thought to test; a person looking finds the rest. On 23 December 2026 this is how the fees page was found to keep its prices off a phone's screen. |
| `snapshot.mjs <file>` | A fingerprint of every element's computed style, on screen and in print. One before a CSS change and one after: the difference is what the change did. |
| `serve-with-csp.py <port>` | `dist/` with the headers parsed out of `public/_headers`. |

## Adding a check

Give a block to `check(async (t) => { … })` and call `t(name, ok, detail)` once
for each thing it proves. Blocks run at the same time, each in its own browser
context, so they must not depend on each other; `{ alone: true }` is for the ones
that measure time. Then break the thing on purpose in a copy of `dist/` and see
the check fail: one that cannot fail is not a check.

## Without a browser

`npm test` runs the unit tests (`scripts/test/`: the form endpoint, the
e-invoicing rules, the helpers), the type check, the build, the header check
(`scripts/check-headers.mjs`, which resolves `_headers` the way Cloudflare does)
and `html-validate` on every built page. Cloudflare runs the same command before
each deploy, so a change that fails any of it never goes live.

## Performance

Lighthouse, against the live site or the CSP server, mobile and desktop. The
goal for `/start/` is above 90; it has not measured below 98 on a phone.
