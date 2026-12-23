/** The whole site: accessibility, search tags, links, contrast, print, the
 *  menu, the drawing, and both calculators. Layout is in layout.mjs; the
 *  landing page, the forms and the e-invoicing check are in enquiry.mjs. */
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BASE, LOCAL, check, settle, still, until, visit, withPage } from './lib.mjs';
import { HIDDEN, ROUTES } from './routes.mjs';

const DESKTOP = { viewport: { width: 1280, height: 900 } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- every page ---------- */

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** axe-core, the standard engine, WCAG 2.2 A and AA. label-content-name-mismatch
 *  is off by default there; Lighthouse turns it on, so it is on here. */
async function accessibility(page) {
  await page.evaluate(axe); // through DevTools: the page's policy would refuse an inline script
  return page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      rules: { 'label-content-name-mismatch': { enabled: true } },
      resultTypes: ['violations'],
    });
    return violations.map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`);
  });
}

/** Text whose colour is too close to the ground behind it, walked up from the
 *  element. axe skips text over images and transparent layers; this does not. */
function weakText() {
  const alpha = (s) => Number(s.match(/rgba?\([^)]*,\s*([\d.]+)\s*\)/)?.[1] ?? 1);
  const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
  const light = (c) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const ground = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && /\d/.test(c) && !(c.startsWith('rgba') && alpha(c) < 0.5)) return rgb(c);
    }
    return [255, 255, 255];
  };
  const weak = new Set();
  for (const el of document.querySelectorAll('body *')) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (!box.width || !box.height || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
    if (el.closest('.nt-sr-only') || (style.color.startsWith('rgba') && alpha(style.color) === 0)) continue;
    const size = parseFloat(style.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    const has = ratio(rgb(style.color), ground(el));
    if (has < need) weak.add(`${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ')[0]} ${has.toFixed(2)} < ${need}`);
  }
  return [...weak];
}

/** What a search engine or a share card reads. */
function headTags() {
  const q = (s) => document.querySelector(s);
  const meta = (n) => q(`meta[name="${n}"]`)?.content ?? q(`meta[property="${n}"]`)?.content;
  const types = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => {
    try {
      const data = JSON.parse(s.textContent);
      return (data['@graph'] ?? [data]).map((n) => n['@type']);
    } catch {
      return ['INVALID'];
    }
  });
  return {
    title: document.title,
    description: meta('description'),
    canonical: q('link[rel=canonical]')?.href,
    ogUrl: meta('og:url'),
    ogTitle: meta('og:title'),
    ogImage: meta('og:image'),
    card: meta('twitter:card'),
    robots: meta('robots') ?? '',
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    lang: document.documentElement.lang,
    types,
  };
}

/** What is wrong with one page's tags. */
function tagFaults(route, m) {
  const why = [];
  const need = (ok, text) => ok || why.push(text);
  need(m.title && m.title.length <= 60, `title is ${m.title?.length} characters`);
  need(m.description?.length >= 70 && m.description.length <= 160, `description is ${m.description?.length} characters`);
  need(m.canonical === `https://${new URL(m.canonical ?? 'https://none').host}${route}`, `canonical ${m.canonical}`);
  need(m.ogUrl === m.canonical, 'og:url is not the canonical');
  need(m.ogTitle && /^https:\/\//.test(m.ogImage ?? '') && m.card === 'summary_large_image', 'share tags');
  need(m.h1.length === 1 && m.h1[0], `${m.h1.length} h1 headings`);
  need(m.lang === 'en-AE', `lang ${m.lang}`);
  need(!/noindex/.test(m.robots), 'noindex on a page that should be found');
  need(!m.types.includes('INVALID'), 'structured data does not parse');
  const has = (type, when = true) => !when || need(m.types.includes(type), `no ${type}`);
  has('AccountingService');
  has('BreadcrumbList', route !== '/');
  has('WebSite', route === '/');
  // Posts carry Article; the brief's index is a collection of them.
  has('Article', /^\/insights\/.+\/$/.test(route) && route !== '/insights/regulatory-brief/');
  has('CollectionPage', route === '/insights/regulatory-brief/');
  has('Service', /^\/advisory\/.+\/$/.test(route));
  return why;
}

/** Runs in the page: text set with typewriter quotes. The site uses ’ “ ”. */
function straightQuotes() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found = [];
  for (let n; (n = walker.nextNode()); ) {
    if (/['"]/.test(n.data) && !n.parentElement.closest('script, style, noscript')) found.push(n.data.trim().replace(/\s+/g, ' ').slice(0, 60));
  }
  return found;
}

check(async (t) => {
  if (LOCAL) {
    const built = readdirSync('dist', { recursive: true })
      .filter((file) => file.endsWith('.html'))
      .map((file) => `/${file.replaceAll('\\', '/').replace(/(^|\/)index\.html$/, '$1')}`)
      .sort();
    const missing = built.filter((r) => !ROUTES.includes(r));
    const gone = ROUTES.filter((r) => !built.includes(r));
    t(`routes.mjs lists exactly the ${built.length} pages in dist/`, !missing.length && !gone.length, `not listed: ${missing.join(' ') || 'none'}; not built: ${gone.join(' ') || 'none'}`);
  }

  const axeFound = [];
  const weak = [];
  const typed = [];
  const tags = new Map();
  const links = new Map();
  await Promise.all(
    ROUTES.flatMap((route) => [
      withPage(DESKTOP, async (page) => {
        await visit(page, route);
        await settle(page);
        tags.set(route, await page.evaluate(headTags));
        weak.push(...(await page.evaluate(weakText)).map((x) => `${route} ${x}`));
        typed.push(...(await page.evaluate(straightQuotes)).map((x) => `${route} ${x}`));
        for (const href of await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')))) {
          if (/^(https?:|mailto:|tel:)/.test(href)) continue;
          const { href: url } = new URL(href, BASE + route);
          if (!links.has(url)) links.set(url, `${route} -> ${href}`);
        }
        axeFound.push(...(await accessibility(page)).map((x) => `1280px ${route} ${x}`));
      }),
      withPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, async (page) => {
        await visit(page, route);
        await settle(page);
        axeFound.push(...(await accessibility(page)).map((x) => `390px ${route} ${x}`));
      }),
    ])
  );
  t(`axe-core: 0 WCAG 2.2 AA violations on ${ROUTES.length} pages at 1280 and 390px`, !axeFound.length, axeFound.slice(0, 8).join(' | '));
  t(`text contrast: 0 failing pairs on ${ROUTES.length} pages`, !weak.length, weak.slice(0, 8).join(' | '));
  t(`typography: curly quotes throughout on ${ROUTES.length} pages`, !typed.length, typed.slice(0, 8).join(' | '));

  // Search tags: every indexable page complete and unlike the others, the
  // hidden ones marked, and the sitemap listing exactly the indexable ones.
  const bad = [];
  const seen = { title: new Map(), description: new Map() };
  for (const route of ROUTES) {
    const m = tags.get(route);
    if (HIDDEN.includes(route)) {
      if (!/noindex/.test(m.robots)) bad.push(`${route} should be noindex`);
      continue;
    }
    const why = tagFaults(route, m);
    for (const key of ['title', 'description']) {
      if (seen[key].has(m[key])) why.push(`${key} repeats ${seen[key].get(m[key])}`);
      seen[key].set(m[key], route);
    }
    if (why.length) bad.push(`${route}: ${why.join(', ')}`);
  }
  await withPage({}, async (page) => {
    const xml = await (await page.request.get(`${BASE}/sitemap.xml`)).text();
    const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    const want = ROUTES.filter((r) => !HIDDEN.includes(r));
    if (!same([...listed].sort(), [...want].sort())) bad.push(`sitemap: extra [${listed.filter((r) => !want.includes(r))}], missing [${want.filter((r) => !listed.includes(r))}]`);

    const pages = new Map();
    const broken = [];
    await Promise.all(
      [...links].map(async ([url, from]) => {
        const { hash } = new URL(url);
        const plain = url.slice(0, url.length - hash.length);
        if (!pages.has(plain)) pages.set(plain, page.request.get(plain).then(async (r) => (r.ok() ? r.text() : null), () => null));
        const html = await pages.get(plain);
        if (html === null) broken.push(from);
        else if (hash && !new RegExp(`id=["']?${hash.slice(1)}["'\\s>]`).test(html)) broken.push(`${from} (no such place on the page)`);
      })
    );
    t(`links: all ${links.size} internal links and anchors lead somewhere`, !broken.length, broken.slice(0, 8).join(' | '));
  });
  t(`search: titles, descriptions, canonicals, one h1, share tags and structured data on ${ROUTES.length - HIDDEN.length} pages; sitemap exact; hidden pages noindex`, !bad.length, bad.slice(0, 8).join(' | '));
});

/* ---------- print ---------- */

for (const route of ['/platform/corporate-tax/', '/business-case/']) {
  check((t) =>
    withPage(DESKTOP, async (page) => {
      await visit(page, route);
      await page.emulateMedia({ media: 'print' });
      const m = await page.evaluate(() => {
        const hidden = (s) => getComputedStyle(document.querySelector(s)).display === 'none';
        const dark = document.querySelector('.nt-dark');
        return {
          furniture: ['.nt-header', '.nt-footer', '.nt-legal', '.nt-burger', '.nt-grid'].filter((s) => !hidden(s)),
          masthead: !hidden('.nt-print-only'),
          dark: dark ? getComputedStyle(dark).backgroundColor : '',
          table: Boolean(document.querySelector('.nt-table')),
        };
      });
      t(`print ${route}: header, footer, legal line and grid hidden`, !m.furniture.length, `still shown: ${m.furniture}`);
      t(`print ${route}: masthead shown, table present, dark band white`, m.masthead && m.table && m.dark === 'rgb(255, 255, 255)', JSON.stringify(m));
    })
  );
}

/* ---------- the desktop menu ---------- */

check((t) =>
  withPage(DESKTOP, async (page) => {
    await visit(page, '/');
    const link = '.nt-nav__item > a[aria-haspopup]';
    const read = () =>
      page.evaluate((s) => {
        const a = document.querySelector(s);
        const menu = document.getElementById(a.getAttribute('aria-controls') ?? '');
        return { expanded: a.getAttribute('aria-expanded'), menu: Boolean(menu), shown: menu && getComputedStyle(menu).display !== 'none', focused: document.activeElement === a };
      }, link);
    const rest = await read();
    t('dropdown: collapsed at rest, and aria-controls names a real menu', rest.expanded === 'false' && rest.menu, JSON.stringify(rest));
    await page.focus(link);
    const open = await read();
    t('dropdown: focus opens it and says so', open.expanded === 'true' && open.shown, JSON.stringify(open));
    await page.keyboard.press('Escape');
    const shut = await read();
    t('dropdown: Escape closes it and returns focus to the link', shut.expanded === 'false' && shut.focused, JSON.stringify(shut));
  })
);

// Is the first submenu link really on screen? Display and aria alone passed
// while the whole menu was clipped by the header.
check((t) =>
  withPage(DESKTOP, async (page) => {
    await visit(page, '/');
    await page.hover('.nt-nav__item > a[aria-haspopup]');
    await still(page);
    const hit = await page.evaluate(() => {
      const a = document.querySelector('.nt-nav__menu a');
      const box = a.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + 12, box.top + box.height / 2);
      return { ok: a.contains(top), got: top ? `${top.tagName}.${top.className}` : 'nothing' };
    });
    t('dropdown: the first submenu link can be hit when open', hit.ok, hit.got);
  })
);

// The path a hand takes: off the link, across the gap, diagonally to an item.
check((t) =>
  withPage(DESKTOP, async (page) => {
    await visit(page, '/');
    const from = await page.locator('.nt-nav__item > a[aria-haspopup]').first().boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.waitForTimeout(150);
    const target = page.locator('.nt-nav__menu a').nth(2);
    const to = await target.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height + 10, { steps: 6 });
    await page.mouse.move(to.x + 40, to.y + to.height / 2, { steps: 14 });
    await page.waitForTimeout(80);
    const open = await page.evaluate(() => getComputedStyle(document.querySelector('.nt-nav__menu')).display !== 'none');
    const want = await target.getAttribute('href');
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForURL(`**${want}`, { timeout: 5000 }).catch(() => {});
    const landed = new URL(page.url()).pathname;
    t('dropdown: stays open while the mouse travels to an item, and the click lands', open && landed === want, `open=${open} landed=${landed} wanted=${want}`);
  })
);

check((t) =>
  withPage({ viewport: { width: 390, height: 780 }, hasTouch: true }, async (page) => {
    await visit(page, '/');
    const burger = page.locator('.nt-burger');
    const box = await burger.boundingBox();
    const expanded = () => burger.getAttribute('aria-expanded');
    const locked = () => page.evaluate(() => getComputedStyle(document.body).overflow === 'hidden');
    t('mobile: menu button visible, at least 44x44, collapsed', box?.width >= 44 && box.height >= 44 && (await expanded()) === 'false');
    await burger.click();
    t('mobile: opens, menu visible, page behind it locked', (await expanded()) === 'true' && (await page.locator('#nt-menu').isVisible()) && (await locked()));
    t('mobile: inline submenus say they are expanded', await page.evaluate(() => [...document.querySelectorAll('.nt-nav__item > a[aria-haspopup]')].every((a) => a.getAttribute('aria-expanded') === 'true')));
    await page.keyboard.press('Escape');
    t('mobile: Escape closes and unlocks', (await expanded()) === 'false' && !(await locked()));
    const skip = await page.evaluate(() => Math.round(document.querySelector('.nt-skip').getBoundingClientRect().height));
    t('skip link at least 44px tall', skip >= 44, `${skip}px`);
  })
);

// The phone menu has its final shape before any script runs, and both
// fallbacks work. A slow phone once painted the stacked no-JavaScript menu,
// a 900px header, and then collapsed it.
check(async (t) => {
  const shape = (page) =>
    page.evaluate(() => {
      const links = getComputedStyle(document.querySelector('#nt-menu'));
      const burger = getComputedStyle(document.querySelector('.nt-burger'));
      return {
        height: Math.round(document.querySelector('.nt-header').getBoundingClientRect().height),
        links: links.visibility === 'visible' && links.position === 'static',
        burger: burger.display !== 'none' && burger.visibility === 'visible',
      };
    });
  const phone = { viewport: { width: 390, height: 844 } };
  await Promise.all([
    withPage(phone, async (page) => {
      await page.route(/Nav\.astro_astro_type_script/, (r) => r.abort());
      await page.goto(`${BASE}/insights/`, { waitUntil: 'domcontentloaded' });
      const early = await shape(page);
      await page.waitForTimeout(3500);
      const late = await until(() => shape(page), (m) => m.links);
      t('phone menu, script blocked: a collapsed bar first, the links after four seconds', early.height <= 100 && !early.links && late.links && !late.burger, JSON.stringify({ early, late }));
    }),
    // With scripts off, DOMContentLoaded does not wait for the stylesheet, so
    // this one waits for load; the visitor never sees the unstyled moment.
    withPage({ ...phone, javaScriptEnabled: false }, async (page) => {
      await page.goto(`${BASE}/insights/`, { waitUntil: 'load' });
      const m = await shape(page);
      t('phone menu, JavaScript off: links shown at once, no dead button', m.links && !m.burger, JSON.stringify(m));
    }),
  ]);
});

/* ---------- buttons ---------- */

const buttonPaint = (selector) => {
  const el = document.querySelector(selector);
  const style = getComputedStyle(el);
  const wipe = getComputedStyle(el, '::before');
  return { text: style.color, border: style.borderTopColor, wipe: wipe.backgroundColor, moved: wipe.transform };
};
for (const [ground, route, selector, text, wipe] of [
  ['white', '/start/', '.lp-quote a.nt-btn', 'rgb(255, 255, 255)', 'rgb(11, 47, 90)'],
  ['dark', '/', '.nt-hero a.nt-btn:not(.nt-btn--ghost)', 'rgb(11, 47, 90)', 'rgb(255, 255, 255)'],
]) {
  check((t) =>
    withPage({ ...DESKTOP }, async (page) => {
      await visit(page, route);
      const button = page.locator(selector).first();
      await button.scrollIntoViewIfNeeded();
      await button.hover();
      await still(page);
      const m = await page.evaluate(buttonPaint, selector);
      const done = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(m.moved);
      t(`button hover on ${ground}: text stays readable over the wipe, border matches it`, m.text === text && m.wipe === wipe && m.border === wipe && done, JSON.stringify(m));
    })
  );
}

/* ---------- the drawing ---------- */

// The headline's ghost layers must break lines exactly where the headline
// does. Three widths, and the landing page's long headline on a phone too.
check(async (t) => {
  const bad = [];
  await Promise.all(
    [1280, 1528, 1920].flatMap((width) =>
      ['/', '/start/', '/business-case/', '/platform/', '/tools/e-invoicing-check/'].map((route) =>
        withPage({ viewport: { width, height: 900 } }, async (page) => {
          await visit(page, route);
          const m = await page.evaluate(() => {
            // Line by line: the widest reach of the text on each line.
            const lines = (el) => {
              const range = document.createRange();
              range.selectNodeContents(el);
              const rows = new Map();
              const left = el.getBoundingClientRect().left;
              for (const r of range.getClientRects()) rows.set(Math.round(r.top), Math.max(rows.get(Math.round(r.top)) ?? 0, Math.round(r.right - left)));
              return [...rows.values()].join(',');
            };
            return ['.nt-extrude__solid', '.nt-extrude__ghost--near', '.nt-extrude__ghost:not(.nt-extrude__ghost--near)'].map((s) => lines(document.querySelector(s)));
          });
          if (new Set(m).size !== 1) bad.push(`${width}px ${route} ${m.join(' | ')}`);
        })
      )
    )
  );
  t('headline: ghost layers break lines exactly where it does (5 pages, 3 widths)', !bad.length, bad.join('\n        '));
});

check(async (t) => {
  await Promise.all(
    [[1440, '/'], [1101, '/'], [1280, '/platform/corporate-tax/'], [1440, '/about/'], [1101, '/start/'], [1440, '/start/']].map(([width, route]) =>
      withPage({ viewport: { width, height: 900 } }, async (page) => {
        await visit(page, route);
        await still(page);
        const m = await page.evaluate(() => {
          const corner = getComputedStyle(document.querySelector('.nt-frame__edge--bottom'), '::before');
          const box = (s) => document.querySelector(s)?.getBoundingClientRect();
          const [copy, aside] = [box('.nt-hero__copy'), box('.nt-hero__aside')];
          const typed = document.querySelector('.nt-run__body');
          return {
            corner: `${corner.width} ${corner.height} ${corner.transform}`,
            overlap: Boolean(copy && aside && copy.right > aside.left + 1),
            clipped: Boolean(typed && typed.scrollWidth > typed.clientWidth + 1),
            lines: [...new Set([...document.querySelectorAll('.nt-run__line')].map((l) => getComputedStyle(l).clipPath))].join('|'),
          };
        });
        const drawn = /^24px 24px (none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(m.corner);
        t(`drawing ${width}px ${route}: corners drawn, headline and console apart, every typed line shown`, drawn && !m.overlap && !m.clipped && (!m.lines || /^(none|inset\((0(px|%)\s*){1,4}\))$/.test(m.lines)), JSON.stringify(m));
      })
    )
  );
});

check((t) =>
  withPage({ reducedMotion: 'reduce' }, async (page) => {
    await visit(page, '/');
    const m = await page.evaluate(() => {
      const name = (s, pseudo) => getComputedStyle(document.querySelector(s), pseudo).animationName;
      return { frame: name('.nt-frame__edge--top', '::before'), dimension: name('.nt-frame__dim', '::before'), typed: name('.nt-run__line'), cursor: name('.nt-run__cursor'), grid: name('.nt-grid'), pulse: name('.nt-pulse') };
    });
    t('reduced motion: frame, dimension line, typed lines, cursor, grid and pulse all still', Object.values(m).every((v) => v === 'none'), JSON.stringify(m));
  })
);

// Stacked cells share one left edge: the third card of the three-column
// grids once sat 26px in from the first two.
check(async (t) => {
  const bad = [];
  await Promise.all(
    [390, 820].flatMap((width) =>
      ['/', '/advisory/', '/about/', '/platform/', '/platform/fs-studio/', '/services/', '/start/'].map((route) =>
        withPage({ viewport: { width, height: 900 } }, async (page) => {
          await visit(page, route);
          const grids = await page.evaluate(() =>
            [...document.querySelectorAll('.nt-cells')].map((grid) => {
              const lefts = [...grid.children].map((c) => Math.round(c.getBoundingClientRect().left + parseFloat(getComputedStyle(c).paddingLeft)));
              const stretched = [...grid.querySelectorAll(':scope > .nt-cell > .nt-link')].filter((a) => a.getBoundingClientRect().width > a.parentElement.getBoundingClientRect().width - 2).length;
              return { spread: Math.max(...lefts) - Math.min(...lefts), stretched };
            })
          );
          grids.forEach((g, i) => (g.spread > 1 || g.stretched) && bad.push(`${width}px ${route} grid ${i + 1}: spread ${g.spread}px, stretched links ${g.stretched}`));
        })
      )
    )
  );
  t('stacked cells: one left edge, and links as wide as their words (7 pages, 390 and 820px)', !bad.length, bad.slice(0, 5).join(' | '));
});

/* ---------- the calculators ---------- */

const figures = (selector, key) =>
  `Object.fromEntries([...document.querySelectorAll('${selector}')].map((e) => [e.dataset.${key}, e.textContent.trim()]))`;

check(async (t) => {
  let served;
  await withPage({ javaScriptEnabled: false }, async (page) => {
    await visit(page, '/platform/corporate-tax/');
    served = await page.evaluate(figures('[data-out]', 'out'));
  });
  await withPage(DESKTOP, async (page) => {
    await visit(page, '/platform/corporate-tax/');
    const run = await page.evaluate(figures('[data-out]', 'out'));
    t('CT calculator: the same figures before and after JavaScript', Object.keys(served).length > 5 && same(served, run), Object.keys(served).filter((k) => served[k] !== run[k]).join(', '));
    const status = () => page.evaluate(() => { const el = document.querySelector('[data-live-status]'); return { said: el.textContent, live: el.getAttribute('aria-live'), atomic: el.getAttribute('aria-atomic') }; });
    const first = await until(status, (m) => m.said);
    t('CT calculator: result spoken on load', /Taxable income AED 1,316,150.*Corporate Tax AED 84,704/.test(first.said), first.said);
    await page.fill('#est-profit', '2,000,000');
    const after = await until(status, (m) => m.said !== first.said);
    t('CT calculator: spoken again once typing stops (polite, whole)', /2,066,150/.test(after.said) && after.live === 'polite' && after.atomic === 'true', JSON.stringify(after));
    await page.fill('#est-addbacks', '100,000');
    const worked = await until(() => page.evaluate(figures('[data-out]', 'out')), (m) => m.taxable === '2,100,000');
    t('CT calculator: 2,000,000 + 100,000 gives 2,100,000 and 155,250', worked.taxable === '2,100,000' && worked.tax === '155,250', JSON.stringify(worked));
  });
});

check((t) =>
  withPage(DESKTOP, async (page) => {
    await visit(page, '/business-case/');
    const m = await until(() => page.evaluate(() => ({ said: document.querySelector('[data-live-status]').textContent, slider: document.querySelector('#bc-reduction').getAttribute('aria-valuetext') })), ({ said, slider }) => said && slider);
    t('business case: result and slider both spoken', /Cost of closing AED [\d,]+\. \d+ hours returned at \d+%/.test(m.said) && /35 percent/.test(m.slider), JSON.stringify(m));
  })
);

// The hero console and the estimator are one computation: the demo company on
// load, and moving either slider re-runs the other.
check(async (t) => {
  const grab = () => ({
    run: Object.fromEntries([...document.querySelectorAll('[data-run]')].map((e) => [e.dataset.run, e.textContent.trim()])),
    box: ['income', 'zero', 'taxed', 'tax', 'current'].map((k) => document.getElementById(`nt-out-${k}`)?.textContent.trim()).join('/'),
    mode: document.getElementById('nt-run')?.dataset.mode,
    hero: document.getElementById('nt-hero-income').value,
    other: document.getElementById('nt-income').value,
  });
  let served;
  await withPage({ javaScriptEnabled: false }, async (page) => {
    await visit(page, '/');
    served = await page.evaluate(grab);
  });
  await withPage({ viewport: { width: 1440, height: 900 } }, async (page) => {
    await visit(page, '/');
    await still(page);
    const run = await page.evaluate(grab);
    t('home: console and estimate the same before and after JavaScript (1,316,150 gives 84,704)', same(served.run, run.run) && served.box === run.box && run.run.tax === '84,704' && run.box === '1,316,150/375,000/941,150/84,704/1,316,150' && run.mode === 'demo', JSON.stringify({ served, run }));
    const spoken = () => page.evaluate(() => document.querySelector('#nt-income').getAttribute('aria-valuetext'));
    t('home: slider speaks its result on load', /AED 1,316,150 taxable income, Corporate Tax AED 84,704/.test(await spoken()), await spoken());
    const drive = async (id, value) => {
      await page.evaluate(([i, v]) => { const s = document.getElementById(i); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); }, [id, String(value)]);
      await still(page);
      return page.evaluate(grab);
    };
    const up = await drive('nt-hero-income', 2_000_000);
    const fill = await page.evaluate(() => document.getElementById('nt-income').style.getPropertyValue('--nt-dim-fill'));
    t(
      'home: the console slider at 2,000,000 re-runs everything (146,250, eff. 7.31%) and says it is an estimate',
      up.run.taxable === '2,000,000' && up.run.tax === '146,250' && up.run.eff === 'eff. 7.31%' && up.run.zero === '(375,000)' && up.box.split('/')[3] === '146,250' && up.other === '2000000' && up.mode === 'estimate' && /income from the slider/.test(up.run.source) && /AED 2,000,000.*AED 146,250/.test(await spoken()) && fill === '40%',
      JSON.stringify(up)
    );
    const down = await drive('nt-income', 300_000);
    t('home: the estimator at 300,000 drives the console back (no tax, all in the zero band)', down.run.tax === '0' && down.run.zero === '(300,000)' && down.hero === '300000' && down.box.split('/')[3] === '0', JSON.stringify(down));
  });
});

// Small Business Relief: the rules, then the page that runs them.
check(async (t) => {
  const { checkSbr } = await import('../../src/lib/sbr.ts');
  const ok = { periodEnd: '2026-12-31', revenue: 2_400_000, earlier: 'yes', resident: true, qfzp: false, mne: false, loss: false };
  const blank = { periodEnd: '', revenue: null, earlier: null, resident: null, qfzp: null, mne: null, loss: null };
  const cases = [
    ['all conditions met', ok, 'available'],
    ['revenue exactly AED 3,000,000 is within', { ...ok, revenue: 3_000_000 }, 'available'],
    ['revenue AED 3,000,001 is over', { ...ok, revenue: 3_000_001 }, 'not-available'],
    ['an earlier period over the threshold', { ...ok, earlier: 'no' }, 'not-available'],
    ['first tax period', { ...ok, earlier: 'first' }, 'available'],
    ['period ending 31 December 2029 is the last', { ...ok, periodEnd: '2029-12-31' }, 'available'],
    ['period ending 1 January 2030 is out', { ...ok, periodEnd: '2030-01-01' }, 'not-available'],
    ['period ending before the regime', { ...ok, periodEnd: '2023-05-31' }, 'not-available'],
    ['non-resident', { ...ok, resident: false }, 'not-available'],
    ['Qualifying Free Zone Person', { ...ok, qfzp: true }, 'not-available'],
    ['multinational group member', { ...ok, mne: true }, 'not-available'],
    ['one question unanswered', { ...ok, mne: null }, 'incomplete'],
    ['blank form', blank, 'incomplete'],
    ['a failure outranks open questions', { ...blank, revenue: 3_500_000 }, 'not-available'],
  ];
  const wrong = cases.filter(([, input, want]) => checkSbr(input).status !== want).map(([name, input, want]) => `${name}: ${checkSbr(input).status}, wanted ${want}`);
  const cost = checkSbr({ ...ok, loss: true }).consequences.some((c) => /forfeit/.test(c));
  t(`Small Business Relief: ${cases.length} cases (threshold edges, earlier periods, the 2029 end date, exclusions) and the cost to a loss`, !wrong.length && cost, wrong.join(' | '));

  await withPage(DESKTOP, async (page) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await visit(page, '/platform/small-business-relief-check/');
    const read = () =>
      page.evaluate(() => ({
        status: document.querySelector('[data-sbr-status]').dataset.sbrStatus,
        headline: document.querySelector('[data-sbr-headline]').textContent,
        revenue: document.querySelector('#sbr-revenue').value,
        cost: !document.querySelector('[data-sbr-cost]').hidden,
        forfeit: /forfeit/.test(document.querySelector('[data-sbr-consequences]').textContent),
        earlier: document.querySelector('[data-sbr-test="earlier"] [data-sbr-mark]').textContent,
        live: document.querySelector('#sbr-live').getAttribute('aria-live'),
        said: document.querySelector('#sbr-live').textContent,
      }));
    const blankPage = await read();
    await page.fill('#sbr-period-end', '2026-12-31');
    await page.fill('#sbr-revenue', '2400000');
    for (const [name, value] of [['earlier', 'yes'], ['resident', 'yes'], ['qfzp', 'no'], ['mne', 'no'], ['loss', 'yes']]) await page.check(`input[name="${name}"][value="${value}"]`);
    await page.locator('#sbr-revenue').blur();
    const yes = await until(read, (m) => /appears to be available/.test(m.said));
    await page.check('input[name="earlier"][value="no"]');
    const no = await until(read, (m) => m.status === 'not-available');
    await page.click('.sbr__reset-btn');
    const cleared = await until(read, (m) => m.status === 'incomplete');
    t(
      'Small Business Relief page: blank, then available with the cost to a loss, then not available, then cleared; spoken politely',
      /6 of 6 questions/.test(blankPage.headline) && yes.status === 'available' && yes.revenue === '2,400,000' && yes.cost && yes.forfeit && yes.live === 'polite' && /appears to be available/.test(yes.said) &&
        no.status === 'not-available' && no.earlier === 'Not met' && !no.cost && cleared.status === 'incomplete' && !errors.length,
      JSON.stringify({ blankPage, yes, no, cleared, errors })
    );
  });
});

// VAT: the arithmetic in whole fils, then the page.
check(async (t) => {
  const { computeVat } = await import('../../src/lib/vat.ts');
  const cases = [
    ['add to 1,000', 1000, 'add', 1000, 50, 1050],
    ['take out of 1,050', 1050, 'extract', 1000, 50, 1050],
    ['take out of 100 (one twenty-first, rounded)', 100, 'extract', 95.24, 4.76, 100],
    ['add to 99.99 (half up to the fils)', 99.99, 'add', 99.99, 5, 104.99],
    ['add to 0', 0, 'add', 0, 0, 0],
  ];
  const wrong = cases
    .map(([name, amount, mode, net, vat, gross]) => [name, computeVat(amount, mode), { net, vat, gross }])
    .filter(([, got, want]) => !got || got.net !== want.net || got.vat !== want.vat || got.gross !== want.gross)
    .map(([name, got]) => `${name}: ${JSON.stringify(got)}`);
  if (computeVat(-5, 'add') !== null || computeVat(null, 'add') !== null) wrong.push('negative or blank should give nothing');
  await withPage(DESKTOP, async (page) => {
    await visit(page, '/tools/vat-calculator/');
    const cells = () => page.evaluate(() => [...document.querySelectorAll('[data-vat]')].map((e) => e.textContent.trim()).join('|'));
    const first = await cells();
    await page.fill('#vat-amount', '2,100');
    await page.check('input[name="mode"][value="extract"]');
    const said = await until(() => page.evaluate(() => { const el = document.querySelector('[data-live-status]'); return { text: el.textContent, live: el.getAttribute('aria-live') }; }), (m) => /Total AED 2,100/.test(m.text));
    const after = await cells();
    await page.fill('#vat-amount', '-3');
    const flagged = await until(() => page.evaluate(() => !document.querySelector('[data-vat-error]').hidden), Boolean);
    t(
      `VAT calculator: ${cases.length} sums in fils; 1,000 gives 1,050, 2,100 gives 2,000 + 100, spoken, a negative flagged`,
      !wrong.length && first === '1,000.00|50.00|1,050.00' && after === '2,000.00|100.00|2,100.00' && /Net AED 2,000\.00\. VAT AED 100\.00\. Total AED 2,100\.00/.test(said.text) && said.live === 'polite' && flagged,
      JSON.stringify({ wrong, first, after, said, flagged })
    );
  });
});

/* ---------- people and fees ---------- */

check((t) =>
  withPage(DESKTOP, async (page) => {
    await visit(page, '/about/');
    const photo = page.locator('#mansur-kothambawala img');
    await photo.scrollIntoViewIfNeeded(); // it loads only when it is near
    await page.waitForFunction(() => document.querySelector('#mansur-kothambawala img')?.naturalWidth > 0, null, { timeout: 5000 }).catch(() => {});
    const data = `[...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).flatMap((j) => j['@graph'] ?? [j])`;
    const m = await page.evaluate(`(() => { const all = ${data}; const person = all.find((n) => n['@type'] === 'Person'); const firm = all.find((n) => n['@type'] === 'AccountingService'); const img = document.querySelector('#mansur-kothambawala img');
      return { name: person?.name, letters: person?.honorificSuffix, id: person?.['@id'], founder: firm?.founder?.[0]?.['@id'], avif: Boolean(document.querySelector('#mansur-kothambawala source[type="image/avif"]')), loaded: img?.naturalWidth > 0, alt: img?.alt, height: img?.getAttribute('height') }; })()`);
    t('about: photo loads (AVIF, sized), and the structured data names the same founder as the firm', m.name === 'Mansur Kothambawala' && m.letters === 'FCCA' && m.id === m.founder && m.avif && m.loaded && /Mansur Kothambawala/.test(m.alt ?? '') && m.height === '531', JSON.stringify(m));
    await visit(page, '/insights/small-business-relief-extended-to-2029/');
    const by = await page.evaluate(`(() => { const article = ${data}.find((n) => n['@type'] === 'Article'); const a = document.querySelector('a.nt-byline__author'); return { type: article?.author?.['@type'], url: article?.author?.url, href: a?.getAttribute('href'), rel: a?.rel, text: a?.textContent }; })()`);
    t('articles: the byline links to the profile, and the structured data names the same person', by.type === 'Person' && /\/about\/#mansur-kothambawala$/.test(by.url ?? '') && by.href === '/about/#mansur-kothambawala' && by.rel === 'author' && /FCCA/.test(by.text ?? ''), JSON.stringify(by));
  })
);

// Fixed fees have one source: every amount a service page or the landing page
// shows must be one the fees page lists.
check(async (t) => {
  const bad = [];
  let listed;
  await withPage({}, async (page) => {
    await visit(page, '/fees/');
    listed = new Set(await page.evaluate(() => [...document.querySelectorAll('.nt-fees tbody td.nt-fig')].map((td) => td.firstChild.textContent.trim())));
    if (listed.size < 6) bad.push(`the fees table has only ${listed.size} different amounts`);
    await visit(page, '/start/');
    const shown = await page.evaluate(() => [...document.querySelectorAll('.lp-price')].map((p) => [...p.childNodes].filter((n) => n.nodeName !== 'SMALL').map((n) => n.textContent).join('').trim().replace(/\s+/g, ' ')));
    if (shown.length !== 5) bad.push(`/start/ shows ${shown.length} fees`);
    for (const fee of shown) if (!listed.has(fee)) bad.push(`/start/ shows ${fee}, which is not on /fees/`);
    await visit(page, '/advisory/tax/');
    const deep = await page.evaluate(() => [...document.querySelectorAll('.nt-svc__deeplinks a')].map((a) => a.getAttribute('href')));
    for (const want of ['corporate-tax-registration', 'corporate-tax-return', 'vat-registration', 'vat-return-filing']) if (!deep.includes(`/advisory/tax/${want}/`)) bad.push(`/advisory/tax/ does not link ${want}`);
  });
  await Promise.all(
    ROUTES.filter((r) => /^\/advisory\/[^/]+\/[^/]+\/$/.test(r)).map((route) =>
      withPage({}, async (page) => {
        await visit(page, route);
        const m = await page.evaluate(() => {
          const data = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).flatMap((j) => j['@graph'] ?? [j]);
          return {
            shown: [...document.querySelectorAll('.nt-svc__fee-amount')].map((e) => e.textContent.trim()),
            offers: data.filter((n) => n['@type'] === 'Service').flatMap((n) => n.offers ?? []).length,
            faq: data.some((n) => n['@type'] === 'FAQPage'),
            token: /\{fee:/.test(document.body.innerHTML),
          };
        });
        for (const fee of m.shown) if (!listed.has(fee.replace(/ (per return|a month)$/, ''))) bad.push(`${route} shows ${fee}, which is not on /fees/`);
        if (!m.shown.length || m.offers !== m.shown.length) bad.push(`${route}: ${m.shown.length} fees shown, ${m.offers} offers in the structured data`);
        if (!m.faq) bad.push(`${route}: no FAQPage`);
        if (m.token) bad.push(`${route}: an unfilled {fee:} token`);
      })
    )
  );
  t('fixed fees: every amount on a service page or /start/ is on /fees/, each is an offer in the structured data, no unfilled tokens', !bad.length, bad.slice(0, 6).join(' | '));
});

/* ---------- a slow phone ---------- */

// Nothing moves while a page loads on a slow phone: 6x slower processor, slow
// network, three loads of each page, one page after another in each lane.
check(
  async (t) => {
    const bad = [];
    const slow = (route, i) =>
      withPage({ viewport: { width: 412, height: 823 } }, async (page, context) => {
        const devtools = await context.newCDPSession(page);
        await devtools.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        await devtools.send('Network.enable');
        await devtools.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
        await page.addInitScript(() => {
          window.__moved = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__moved += entry.value;
          }).observe({ type: 'layout-shift', buffered: true });
        });
        await page.goto(BASE + route, { waitUntil: 'load' });
        await page.waitForTimeout(2500);
        const moved = await page.evaluate(() => window.__moved);
        if (moved >= 0.01) bad.push(`${route} load ${i + 1}: ${moved.toFixed(3)}`);
      });
    const lanes = [
      ['/', '/start/'],
      ['/insights/first-corporate-tax-return-what-breaks/', '/contact/'],
      ['/platform/corporate-tax/', '/tools/e-invoicing-check/'],
    ];
    await Promise.all(
      lanes.map(async (routes) => {
        for (const route of routes) for (let i = 0; i < 3; i += 1) await slow(route, i);
      })
    );
    t('nothing moves while loading on a slow phone (6 pages, 3 loads each, layout shift under 0.01)', !bad.length, bad.join(' | '));
  },
  { alone: true }
);
