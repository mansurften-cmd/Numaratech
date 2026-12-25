/** Layout on every page, at the sizes people use. Each page is opened twice,
 *  as a phone and as a desktop, and resized through the list; faults() then
 *  reads the geometry.
 *
 *  Most of these tests exist because the fault happened once: a list set one
 *  word to a line (live 5 to 23 December 2026 on two pages, 19 to 23 on a
 *  third), headings sitting on the text below them, a menu button pushed onto
 *  a second line, a button wider than its column, a picture running out of its
 *  own frame. */
import { BASE, check, settle, still, visit, withPage } from './lib.mjs';
import { accessibility, weakText } from './reading.mjs';
import { ROUTES } from './routes.mjs';

const PHONES = [[320, 568], [344, 882], [360, 740], [375, 667], [390, 844], [414, 896], [600, 960], [720, 1024], [768, 1024], [820, 1180], [844, 390], [999, 700]];
const DESKTOPS = [[1000, 800], [1024, 768], [1100, 800], [1101, 800], [1280, 800], [1440, 900], [1920, 1080]];

/** Runs in the page. Returns what is wrong, in words that stay the same from
 *  one width to the next, so that repeats can be grouped. */
function faults() {
  const width = document.documentElement.clientWidth;
  const found = new Set();
  const say = (text, el) => {
    const words = el ? (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34) : '';
    const tag = el ? `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className ?? '').split(' ')[0]}` : '';
    found.add([text, tag, words && `“${words}”`].filter(Boolean).join(' '));
  };
  const box = (el) => el.getBoundingClientRect();
  const skip = '.nt-sr-only, .nt-form__trap, .nt-skip, [aria-hidden="true"], .nt-grid, .nt-grid--v';
  const seen = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !el.closest(skip) && box(el).width > 0;
  const all = (selector) => [...document.querySelectorAll(selector)].filter(seen);

  // Nothing reaches past the edge of the screen.
  if (document.documentElement.scrollWidth > width + 1) say('the page scrolls sideways');
  for (const el of all('body *')) {
    if (el.closest('.nt-table-scroll') && !el.matches('.nt-table-scroll')) continue;
    if (el.closest('svg') && !el.matches('svg')) continue;
    if (box(el).right > width + 1 || box(el).left < -1) say('goes past the edge of the screen:', el);
  }

  // Nothing is wider than the box drawn round it, or cut off by it.
  for (const el of all('.nt-btn, button, summary, .nt-chip, .nt-chip > span, dd, h1, h2, h3')) {
    if (getComputedStyle(el).display !== 'inline' && el.scrollWidth > el.clientWidth + 1) say('is wider than its box:', el);
  }
  for (const el of all('p, dd, dt, span, a, td, th, li, legend, label')) {
    if (/hidden|clip/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 2) say('is cut off:', el);
  }
  for (const frame of all('.nt-console, .lp-panel, .nt-form, .nt-table-scroll, .nt-next, form')) {
    if (/auto|scroll/.test(getComputedStyle(frame).overflowX)) continue;
    const out = [...frame.querySelectorAll('*')].find((el) => seen(el) && !el.closest('svg, .nt-table-scroll') && box(el).right > box(frame).right + 1);
    if (out) say('runs out of its frame:', out);
  }
  // Nothing sticks out of the column it sits in, even by a little: on a small
  // phone the landing page's first button once ran past the text above it.
  for (const el of all('body *')) {
    const own = getComputedStyle(el);
    const column = el.parentElement;
    const outer = getComputedStyle(column);
    if (own.display === 'inline' || /absolute|fixed/.test(own.position) || parseFloat(own.marginLeft) < 0 || parseFloat(own.marginRight) < 0) continue;
    if (column === document.body || /inline$|contents/.test(outer.display) || el.closest('svg, table')) continue;
    const right = box(column).right - parseFloat(outer.paddingRight) - parseFloat(outer.borderRightWidth);
    const left = box(column).left + parseFloat(outer.paddingLeft) + parseFloat(outer.borderLeftWidth);
    if (box(el).right > right + 1.5 || box(el).left < left - 1.5) say('sticks out of its column:', el);
  }
  // The fees page kept its prices off the right of every phone until 23
  // December 2026: a table that has to be swiped hides what people came for.
  for (const el of all('.nt-table-scroll')) {
    if (el.scrollWidth > el.clientWidth + 1) say('a table has to be swiped sideways:', el.querySelector('caption') ?? el);
  }
  for (const el of document.querySelectorAll('svg[width], img[width]')) {
    if (el.checkVisibility() && Number(el.getAttribute('width')) > 4 && box(el).width < 4 && seen(el.parentElement)) say('picture squeezed to nothing in', el.parentElement);
  }

  // Text gets a column it can be read in: more than about nine characters.
  for (const el of all('p, li, dd, dt, h1, h2, h3, h4, td, th, label, legend, summary, figcaption, blockquote, .nt-svc__fee-label')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (own.length < 30 || getComputedStyle(el).display === 'inline') continue;
    // The text's own lines, not the height of the box: a cell can be tall
    // because of its neighbour.
    const range = document.createRange();
    range.selectNodeContents(el);
    const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top / 6))).size;
    if (lines > 4 && el.textContent.trim().length / lines < 9) say('has a word or so to a line:', el);
  }

  // A list's marker sits beside the words, and two figures never touch.
  for (const el of all('li')) {
    const mark = getComputedStyle(el, '::before');
    const own = getComputedStyle(el);
    if (mark.content === 'none' || mark.position !== 'absolute') continue;
    const [left, width, top, height] = [mark.left, mark.width, mark.top, mark.height].map(parseFloat);
    // Not the small cross on the rule above a cell, which stays clear of it.
    if (left + width > parseFloat(own.paddingLeft) && top + height > parseFloat(own.paddingTop)) say('words on top of the marker:', el);
  }
  const words = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect();
  };
  for (const el of all('.nt-num, td')) {
    const next = el.nextElementSibling;
    if (!next || !seen(next) || !/\d\W*$/.test(el.textContent) || !/^\W*\d/.test(next.textContent)) continue;
    if (words(next).left - words(el).right < 6 && words(next).top < words(el).bottom) say('runs into the next figure:', el);
  }

  // Headings keep clear of what follows, and hyphenated words stay whole.
  for (const el of all('main h1, main h2, main h3')) {
    const next = el.nextElementSibling;
    if (!next || !seen(next) || next.matches('svg')) continue;
    const beside = box(next).left > box(el).right - 2 || box(next).right < box(el).left + 2;
    const gap = box(next).top - box(el).bottom;
    if (!beside && gap < 5 && gap > -box(el).height) say(`has ${gap < -1 ? 'the next block on top of it' : 'no space under it'}:`, el);
  }
  for (const el of all('main h1, main h2, main h3, main h4, main legend, main summary, main .nt-btn')) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let text; (text = walker.nextNode()); ) {
      for (const { index } of text.data.matchAll(/[\p{L}\p{N}]-(?=[\p{L}\p{N}])/gu)) {
        const top = (at) => {
          const range = document.createRange();
          range.setStart(text, at);
          range.setEnd(text, at + 1);
          return range.getBoundingClientRect().top;
        };
        if (top(index + 2) > top(index) + 4) say('breaks a hyphenated word:', el);
      }
    }
  }

  // Things to press are at least 24px tall (WCAG 2.2, 2.5.8).
  for (const el of all('a, button, summary, input:not([type="hidden"])')) {
    if (getComputedStyle(el).display === 'inline' || el.closest('.nt-chip, .nt-table-scroll')) continue;
    if (box(el).height < 23.5) say('is under 24px tall:', el);
  }

  // The menu: a button beside the name below 1000px, one line of links above.
  const nav = document.querySelector('.nt-nav');
  if (nav) {
    const burger = nav.querySelector('.nt-burger');
    const links = nav.querySelector('.nt-nav__links');
    const open = links.checkVisibility({ visibilityProperty: true });
    if (width < 1000) {
      if (!seen(burger) || open) say('small screen without the menu button');
      else if (box(burger).top > box(nav.querySelector('.nt-brand')).bottom - 6) say('the menu button is on a second line');
    } else if (seen(burger) || !open || box(links).height > 60) say('the menu is not one line of links');
  }
  return [...found];
}

/** Collects faults and says each once: fault -> page -> the widths it shows at. */
function ledger(sizes) {
  const seen = new Map();
  return {
    add(fault, page, width) {
      if (!seen.has(fault)) seen.set(fault, new Map());
      const at = seen.get(fault);
      at.set(page, [...(at.get(page) ?? []), width]);
    },
    rows: () =>
      [...seen].map(([fault, at]) => {
        const pages = [...at.keys()].sort();
        const widths = [...new Set([...at.values()].flat())].sort((a, b) => a - b);
        const where = pages.length > 4 ? `${pages.slice(0, 3).join(' ')} and ${pages.length - 3} more` : pages.join(' ');
        return `${where}: ${fault} (${widths.length === sizes ? 'every size' : `${widths.join(', ')}px`})`;
      }),
  };
}

/** The same message from many pages, said once: message -> pages. */
function gather() {
  const seen = new Map();
  return {
    add: (page, text) => seen.set(text, (seen.get(text) ?? new Set()).add(page)),
    rows: () =>
      [...seen].map(([text, at]) => {
        const pages = [...at].sort();
        return `${pages.length > 4 ? `${pages.slice(0, 3).join(' ')} and ${pages.length - 3} more` : pages.join(' ')}: ${text}`;
      }),
  };
}
/** Cloudflare can add its own analytics script to a page on its way out. The
 *  site's policy refuses it, so it does nothing but log an error. */
const plain = (text) =>
  text.includes('cloudflareinsights.com')
    ? 'Cloudflare adds its analytics script, and our policy refuses it. To stop it: Cloudflare dashboard, Web Analytics, numaratech.me, Manage site, Disable.'
    : text;

/** Every route in both forms: layout, anything the browser complained of, and
 *  the promise on the security page: no cookies, and nothing from elsewhere. */
check(async (t) => {
  const layout = ledger(PHONES.length + DESKTOPS.length);
  const complaints = gather();
  const outside = gather();
  await Promise.all(
    ROUTES.flatMap((route) =>
      [
        [PHONES, { isMobile: true, hasTouch: true }],
        [DESKTOPS, {}],
      ].map(([sizes, device]) =>
        withPage({ viewport: { width: sizes[0][0], height: sizes[0][1] }, ...device }, async (page, context) => {
          // An answer from elsewhere, not a request: one the policy refused never left.
          page.on('response', (r) => !r.url().startsWith(`${BASE}/`) && !r.url().startsWith('data:') && outside.add(route, `asks ${r.url().slice(0, 90)}`));
          page.on('console', (m) => m.type() === 'error' && complaints.add(route, plain(m.text()).slice(0, 170)));
          page.on('pageerror', (e) => complaints.add(route, e.message.slice(0, 110)));
          page.on('response', (r) => r.status() >= 400 && complaints.add(route, `${r.status()} ${r.url()}`));
          await visit(page, route);
          await settle(page);
          for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height });
            for (const fault of await page.evaluate(faults)) layout.add(fault, route, width);
          }
          for (const { name } of await context.cookies()) outside.add(route, `sets the cookie ${name}`);
        })
      )
    )
  );
  const rows = layout.rows();
  t(`layout: no faults on ${ROUTES.length} pages at ${PHONES.length + DESKTOPS.length} sizes, 320 to 1920px`, rows.length === 0, rows.join('\n        '));
  t(`no console errors, blocked scripts or failed requests on ${ROUTES.length} pages, as a phone and as a desktop`, !complaints.rows().length, complaints.rows().join('\n        '));
  t(`no cookies, and nothing loaded from any other site, on ${ROUTES.length} pages`, !outside.rows().length, outside.rows().join('\n        '));
});

/** The pages again, in use: questions answered, forms sent with mistakes,
 *  every answer open, and figures far longer than anyone's. */
const tick = (page, selector) => page.evaluate((s) => document.querySelectorAll(s).forEach((el) => el.checked || el.click()), selector);
const answer = async (page, answers) => {
  for (const [name, value] of Object.entries(answers)) await tick(page, `input[name="${name}"][value="${value}"]`);
};
const LONG = '987654321987';
/** Fills in a page's forms and sends them. The answer is given here: a status,
 *  or none at all, which leaves the page waiting. */
const sendAll = (ids, status) => async (page) => {
  await page.route('**/api/enquiry', (route) => status && route.fulfill({ status, json: { ok: status === 200, error: 'delivery' } }));
  for (const id of ids) {
    for (const [name, value] of Object.entries({ name: 'Mohammed Abdulrahman Al-Hashimi', email: 'mohammed.abdulrahman@example-trading.ae', phone: '+971 50 123 4567', message: 'Two licences.' })) {
      const field = page.locator(`#${id}-${name}`);
      if (await field.count()) await field.fill(value);
    }
    await page.locator(`#${id} button[type="submit"]`).click();
    await page.locator({ 0: `#${id} [data-lead-wait]`, 200: `#${id}-done`, 502: `#${id} [data-lead-whatsapp]` }[status]).waitFor({ state: 'visible' });
  }
};
const IN_USE = [
  ...[['waiting for an answer', 0], ['sent', 200], ['not sent', 502]].flatMap(([state, status]) => [
    ['/start/', `forms ${state}`, sendAll(['lead', 'call-form'], status)],
    ['/contact/', `forms ${state}`, sendAll(['call', 'enquiry'], status)],
  ]),
  ['/start/', 'all ticked, forms sent empty', async (page) => {
    await tick(page, '[data-ready] input, [data-services] input');
    await answer(page, { 'einv-band': 'over50' });
    await page.evaluate(() => document.querySelectorAll('details').forEach((el) => { el.open = true; }));
    for (const id of ['lead', 'call-form']) await page.locator(`#${id} button[type="submit"]`).click();
  }],
  ['/contact/', 'forms sent empty, another day', async (page) => {
    await page.evaluate(() => document.querySelector('#call [name="call_day"][value=""]').click());
    for (const id of ['call', 'enquiry']) await page.locator(`#${id} button[type="submit"]`).click();
  }],
  ['/tools/e-invoicing-check/', 'in scope', (page) => answer(page, { who: 'company', sells: 'business', revenue: 'over50' })],
  ['/tools/e-invoicing-check/', 'consumer sales', (page) => answer(page, { who: 'company', sells: 'consumer', buys: 'yes', revenue: 'under50' })],
  ['/tools/e-invoicing-check/', 'out of scope', (page) => answer(page, { who: 'individual', vat: 'no' })],
  ['/platform/small-business-relief-check/', 'relief available', async (page) => {
    await page.fill('#sbr-period-end', '2026-12-31');
    await page.fill('#sbr-revenue', '2400000');
    await answer(page, { earlier: 'yes', resident: 'yes', qfzp: 'no', mne: 'no', loss: 'yes' });
  }],
  ['/platform/small-business-relief-check/', 'long figures, not available', async (page) => {
    await page.fill('#sbr-period-end', '2030-12-31');
    await page.fill('#sbr-revenue', LONG);
    await answer(page, { earlier: 'no', resident: 'no', qfzp: 'yes', mne: 'yes', loss: 'yes' });
  }],
  ['/platform/corporate-tax/', 'long figures', async (page) => {
    for (const id of ['revenue', 'profit', 'addbacks']) await page.fill(`#est-${id}`, LONG);
  }],
  ['/platform/corporate-tax/', 'a long loss', async (page) => {
    await page.fill('#est-profit', `-${LONG}`);
    await page.fill('#est-addbacks', '0');
  }],
  ['/business-case/', 'long figures', async (page) => {
    for (const [id, value] of [['entities', '9999'], ['closes', '365'], ['hours', '9999'], ['rate', '99999']]) await page.fill(`#bc-${id}`, value);
  }],
  ['/tools/filing-dates/', 'thirteen returns', async (page) => {
    await page.selectOption('#fd-year-end', '5');
    await answer(page, { vat: 'monthly' });
  }],
  ['/tools/vat-calculator/', 'long figures', (page) => page.fill('#vat-amount', `${LONG}.55`)],
];
check(async (t) => {
  const phones = [[320, 568], [360, 740], [390, 844], [768, 1024]];
  const desktops = [[1000, 800], [1280, 800]];
  const layout = ledger(phones.length + desktops.length);
  const reading = gather();
  await Promise.all(
    IN_USE.flatMap(([route, state, act]) =>
      [
        [phones, { isMobile: true, hasTouch: true }],
        [desktops, {}],
      ].map(([sizes, device]) =>
        withPage({ viewport: { width: sizes[0][0], height: sizes[0][1] }, reducedMotion: 'reduce', ...device }, async (page) => {
          await visit(page, route);
          await act(page);
          await still(page);
          await settle(page);
          // The WhatsApp button offered when a form fails to send was white on
          // white until 23 December 2026: there, but not to be seen.
          for (const fault of await page.evaluate(weakText)) reading.add(`${route} (${state})`, `contrast: ${fault}`);
          if (device.isMobile) for (const fault of await accessibility(page)) reading.add(`${route} (${state})`, fault);
          for (const [width, height] of sizes) {
            await page.setViewportSize({ width, height });
            for (const fault of await page.evaluate(faults)) layout.add(fault, `${route} (${state})`, width);
          }
        })
      )
    )
  );
  const rows = layout.rows();
  t(`layout in use: ${IN_USE.length} states, answered, sent, waiting, not sent, with mistakes and with very long figures, at ${phones.length + desktops.length} sizes`, rows.length === 0, rows.join('\n        '));
  t(`in use, everything can still be read: contrast and axe-core, in the same ${IN_USE.length} states`, !reading.rows().length, reading.rows().join('\n        '));
});

/** The menu drawer opens on a tap, scrolls, and reaches its last link. */
check(async (t) => {
  const bad = [];
  await Promise.all(
    [[320, 568], [390, 844], [844, 390], [768, 1024]].map(([width, height]) =>
      withPage({ viewport: { width, height }, isMobile: true, hasTouch: true }, async (page) => {
        await visit(page, '/');
        await page.locator('.nt-burger').tap();
        await still(page);
        const menu = await page.evaluate(() => {
          const el = document.querySelector('#nt-menu');
          const last = [...el.querySelectorAll('a')].pop();
          return {
            open: document.querySelector('.nt-burger').getAttribute('aria-expanded') === 'true' && el.checkVisibility({ visibilityProperty: true }),
            scrolls: /auto|scroll/.test(getComputedStyle(el).overflowY),
            reachable: last.getBoundingClientRect().bottom <= innerHeight + 1 || el.scrollHeight > el.clientHeight,
            centred: getComputedStyle(el.querySelector('.nt-btn')).justifyContent === 'center',
          };
        });
        for (const [what, ok] of Object.entries(menu)) if (!ok) bad.push(`${width}x${height}: not ${what}`);
      })
    )
  );
  t('menu drawer: opens on a tap, scrolls, reaches its last link, button text centred (320, 390, 768, landscape)', bad.length === 0, bad.join(' | '));
});
