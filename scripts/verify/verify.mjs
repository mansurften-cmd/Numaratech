// Playwright resolves from node_modules when installed locally; set
// PLAYWRIGHT_PKG to an absolute path where it is only available globally
// (this project's build sandbox: /opt/node22/lib/node_modules/playwright).
import { createRequire } from 'node:module';
// require() resolves a directory through its package.json; ESM import() does
// not, so a global install path must go through require.
const pw = process.env.PLAYWRIGHT_PKG ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_PKG) : await import('playwright');
const chromium = pw.chromium ?? pw.default?.chromium;
const B = process.env.VERIFY_BASE ?? 'http://127.0.0.1:4322';
const ROUTES = ['/','/advisory/','/advisory/accounting-audit/','/advisory/tax/','/advisory/risk-compliance/','/platform/',
  '/platform/corporate-tax/','/platform/fs-studio/','/services/','/business-case/','/about/','/insights/',
  '/insights/first-corporate-tax-return-what-breaks/','/insights/closing-the-books-in-five-days/',
  '/insights/audit-trail-as-a-design-requirement/','/contact/','/contact/sent/','/privacy/','/terms/','/404.html',
  '/platform/small-business-relief-check/','/insights/small-business-relief-extended-to-2029/',
  '/insights/regulatory-brief/','/insights/regulatory-brief/week-to-2026-10-18/',
  '/advisory/tax/corporate-tax-registration/','/advisory/tax/corporate-tax-return/','/advisory/tax/vat-registration/','/advisory/tax/vat-return-filing/','/advisory/accounting-audit/bookkeeping/','/advisory/risk-compliance/goaml-registration/','/advisory/tax/e-invoicing/','/tools/','/tools/vat-calculator/','/partners/','/changing-accountants/','/security/','/insights/uae-e-invoicing-readiness-checklist/','/insights/corporate-tax-year-end-checklist/','/insights/vat-return-checklist/','/advisory/tax/free-zone-corporate-tax/','/advisory/tax/tax-deregistration/','/advisory/tax/ubo-filing/','/advisory/accounting-audit/payroll-wps/','/advisory/accounting-audit/audit-file-preparation/','/fees/','/case-studies/','/case-studies/late-corporate-tax-registrations/','/case-studies/full-return-to-keep-a-loss/','/case-studies/vat-registration-after-record-amendment/','/case-studies/our-own-goaml-registration/','/start/'];
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const R = []; const t = (name, ok, d='') => R.push([name, !!ok, d]);

// CSP violations + page errors across every route
{ const p = await b.newPage(); const v = [];
  p.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) v.push(m.text().slice(0,80)); });
  p.on('pageerror', e => v.push('pageerror: ' + e.message.slice(0,80)));
  for (const r of ROUTES) await p.goto(B+r, { waitUntil: 'networkidle' });
  t(`no CSP violations / page errors on ${ROUTES.length} routes`, v.length===0, v.join(' | ')); await p.close(); }

// PRINT: both calculators, print media
{ const p = await b.newPage({ viewport:{width:1280,height:900} });
  for (const r of ['/platform/corporate-tax/','/business-case/']) {
    await p.goto(B+r,{waitUntil:'networkidle'}); await p.emulateMedia({ media:'print' });
    const x = await p.evaluate(() => { const h=s=>{const e=document.querySelector(s); return e?getComputedStyle(e).display==='none':'absent';};
      const dark=document.querySelector('.nt-dark'); return { header:h('.nt-header'), footer:h('.nt-footer'), legal:h('.nt-legal'),
      burger:h('.nt-burger'), masthead: getComputedStyle(document.querySelector('.nt-print-only')).display!=='none',
      grid:h('.nt-grid'), darkBg: dark?getComputedStyle(dark).backgroundColor:'n/a', table: !!document.querySelector('.nt-table') }; });
    t(`print ${r}: header/footer/legal/burger hidden`, x.header===true&&x.footer===true&&x.legal===true&&x.burger===true, JSON.stringify(x));
    t(`print ${r}: masthead shown, table present, grid hidden, dark band white`, x.masthead&&x.table&&x.grid===true&&/255, 255, 255/.test(x.darkBg), x.darkBg);
    await p.emulateMedia({ media:'screen' }); }
  await p.close(); }

// DESKTOP DROPDOWN ARIA
{ const p = await b.newPage({ viewport:{width:1280,height:900} }); await p.goto(B+'/',{waitUntil:'networkidle'});
  const a = await p.evaluate(() => { const l=document.querySelector('.nt-nav__item > a[aria-haspopup]'); return { start:l?.getAttribute('aria-expanded'), controls: !!document.getElementById(l?.getAttribute('aria-controls')||'') }; });
  t('dropdown: aria-expanded=false at rest, aria-controls resolves', a.start==='false'&&a.controls, JSON.stringify(a));
  await p.focus('.nt-nav__item > a[aria-haspopup]');
  const f = await p.evaluate(() => { const l=document.querySelector('.nt-nav__item > a[aria-haspopup]'); const m=document.getElementById(l.getAttribute('aria-controls')); return { exp:l.getAttribute('aria-expanded'), vis:getComputedStyle(m).display!=='none' }; });
  t('dropdown: focus sets aria-expanded=true and menu visible', f.exp==='true'&&f.vis, JSON.stringify(f));
  await p.keyboard.press('Escape');
  const e = await p.evaluate(() => ({ exp:document.querySelector('.nt-nav__item > a[aria-haspopup]').getAttribute('aria-expanded'), focusOnLink: document.activeElement===document.querySelector('.nt-nav__item > a[aria-haspopup]') }));
  t('dropdown: Escape collapses and returns focus to the link', e.exp==='false'&&e.focusOnLink, JSON.stringify(e));
  await p.close(); }

// DROPDOWN IS ACTUALLY ON SCREEN: hit-test the first submenu link. Checking
// display/aria alone passed while the whole menu was clipped by the header.
{ const p = await b.newPage({ viewport:{width:1280,height:900} }); await p.goto(B+'/',{waitUntil:'networkidle'});
  await p.hover('.nt-nav__item > a[aria-haspopup]'); await p.waitForTimeout(200);
  const h = await p.evaluate(() => { const a=document.querySelector('.nt-nav__menu a'); const r=a.getBoundingClientRect();
    const hit=document.elementFromPoint(r.left+12, r.top+r.height/2); return { ok: hit===a || a.contains(hit), got: hit? hit.tagName+'.'+(hit.className+'').split(' ')[0] : 'none' }; });
  t('dropdown: first submenu link is hit-testable when open (not clipped)', h.ok, h.got); await p.close(); }

// DROPDOWN SURVIVES THE JOURNEY: hover the parent, then move the mouse in
// small steps down through the gap and diagonally to a submenu link, and
// click it. This is the path a hand takes; the menu used to close en route.
{ const p = await b.newPage({ viewport:{width:1280,height:900} }); await p.goto(B+'/',{waitUntil:'networkidle'});
  const link = p.locator('.nt-nav__item > a[aria-haspopup]').first(); const lb = await link.boundingBox();
  await p.mouse.move(lb.x + lb.width/2, lb.y + lb.height/2); await p.waitForTimeout(150);
  const target = p.locator('.nt-nav__menu a').nth(2); const tb = await target.boundingBox();
  // straight down out of the link, then diagonally across to the third item
  await p.mouse.move(lb.x + lb.width/2, lb.y + lb.height + 10, { steps: 6 });
  await p.mouse.move(tb.x + 40, tb.y + tb.height/2, { steps: 14 });
  await p.waitForTimeout(80);
  const stillOpen = await p.evaluate(() => getComputedStyle(document.querySelector('.nt-nav__menu')).display !== 'none');
  const href = await target.getAttribute('href');
  await p.mouse.down(); await p.mouse.up(); await p.waitForLoadState('domcontentloaded').catch(()=>{}); await p.waitForTimeout(300);
  const landed = new URL(p.url()).pathname;
  t('dropdown: stays open while the mouse travels to a submenu item, and the click lands', stillOpen && landed === href, `open=${stillOpen} landed=${landed} wanted=${href}`);
  await p.close(); }

// HERO EXTRUDE: ghost layers must break lines exactly where the headline does.
{ for (const w of [1280, 1528, 1920]) { const p = await b.newPage({ viewport:{width:w,height:900} });
    for (const r of ['/','/business-case/','/platform/']) { await p.goto(B+r,{waitUntil:'networkidle'});
      const m = await p.evaluate(() => { const rects=el=>{const rg=document.createRange(); rg.selectNodeContents(el); return [...rg.getClientRects()].map(x=>Math.round(x.width)).join(',');};
        return { solid: rects(document.querySelector('.nt-extrude__solid')), ghost: rects(document.querySelector('.nt-extrude__ghost')) }; });
      t(`extrude ${w}px ${r}: ghost line boxes == headline line boxes`, m.solid===m.ghost, `solid[${m.solid}] ghost[${m.ghost}]`); }
    await p.close(); } }

// PRIMARY BUTTON HOVER stays visible on a white ground.
{ const p = await b.newPage({ viewport:{width:1280,height:900} }); await p.goto(B+'/contact/',{waitUntil:'networkidle'});
  // `main` scope: the first a.nt-btn on the page is the nav CTA, which sits on the dark header and inverts.
  const btn = p.locator('main a.nt-btn:not(.nt-btn--ghost)').first(); await btn.scrollIntoViewIfNeeded(); await btn.hover(); await p.waitForTimeout(400);
  const c = await p.evaluate(() => { const a=document.querySelector('main a.nt-btn:not(.nt-btn--ghost)'); const cs=getComputedStyle(a), pb=getComputedStyle(a,'::before');
    return { color: cs.color, border: cs.borderTopColor, wipe: pb.transform, wipeBg: pb.backgroundColor }; });
  t('button hover on white: white text over navy wipe, navy border', c.color==='rgb(255, 255, 255)' && /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/.test(c.wipe) && c.wipeBg==='rgb(11, 47, 90)' && c.border==='rgb(11, 47, 90)', JSON.stringify(c));
  await p.close(); }

// PRIMARY BUTTON HOVER on a dark band inverts to white, so it does not sink
// into the navy ground.
{ const p = await b.newPage({ viewport:{width:1280,height:900} }); await p.goto(B+'/',{waitUntil:'networkidle'});
  const btn = p.locator('.nt-hero a.nt-btn:not(.nt-btn--ghost)').first(); await btn.hover(); await p.waitForTimeout(400);
  const c = await p.evaluate(() => { const a=document.querySelector('.nt-hero a.nt-btn:not(.nt-btn--ghost)'); const cs=getComputedStyle(a), pb=getComputedStyle(a,'::before');
    return { color: cs.color, wipeBg: pb.backgroundColor, border: cs.borderTopColor }; });
  t('button hover on dark: navy text over white wipe, white border', c.color==='rgb(11, 47, 90)' && c.wipeBg==='rgb(255, 255, 255)' && c.border==='rgb(255, 255, 255)', JSON.stringify(c));
  await p.close(); }

// NO BUTTON CLIPS ITS OWN CONTENT (the wipe relies on overflow:hidden).
{ for (const w of [1280, 900]) { const p = await b.newPage({ viewport:{width:w,height:900} });
    const clipped = [];
    for (const r of ['/','/contact/','/platform/corporate-tax/']) { await p.goto(B+r,{waitUntil:'networkidle'});
      for (const sel of ['.nt-nav a.nt-btn', '.nt-hero a.nt-btn', 'main a.nt-btn']) { const el = p.locator(sel).first(); if (!(await el.count()) || !(await el.isVisible())) continue; // below 1000px the nav CTA lives in the closed drawer
        await el.hover(); await p.waitForTimeout(350);
        const c = await el.evaluate(e => ({ sw: e.scrollWidth, cw: e.clientWidth, sh: e.scrollHeight, ch: e.clientHeight }));
        if (c.sw > c.cw + 1 || c.sh > c.ch + 1) clipped.push(`${w}px ${r} ${sel} ${JSON.stringify(c)}`); } }
    t(`buttons: none clip their content on hover at ${w}px`, clipped.length===0, clipped.join(' | ')); await p.close(); } }

// LIVE STATUS + VALUETEXT on both calculators
{ const p = await b.newPage({ viewport:{width:1280,height:900} });
  await p.goto(B+'/platform/corporate-tax/',{waitUntil:'networkidle'}); await p.waitForTimeout(150);
  const s0 = await p.evaluate(() => document.querySelector('[data-live-status]')?.textContent);
  t('CT live status populated on load', /Taxable income AED 1,316,150.*Corporate Tax AED 84,704/.test(s0||''), s0);
  await p.fill('#est-profit','2,000,000'); await p.waitForTimeout(900);
  const s1 = await p.evaluate(() => ({ txt: document.querySelector('[data-live-status]')?.textContent, live: document.querySelector('[data-live-status]')?.getAttribute('aria-live'), atomic: document.querySelector('[data-live-status]')?.getAttribute('aria-atomic') }));
  t('CT live status updates after input settles (aria-live=polite, atomic)', /2,066,150/.test(s1.txt||'')&&s1.live==='polite'&&s1.atomic==='true', JSON.stringify(s1));
  await p.goto(B+'/business-case/',{waitUntil:'networkidle'}); await p.waitForTimeout(150);
  const b0 = await p.evaluate(() => ({ txt: document.querySelector('[data-live-status]')?.textContent, vt: document.querySelector('#bc-reduction')?.getAttribute('aria-valuetext') }));
  t('BC live status populated + range aria-valuetext', /Cost of closing AED [\d,]+\. \d+ hours returned at \d+%/.test(b0.txt||'')&&/35 percent/.test(b0.vt||''), JSON.stringify(b0));
  await p.goto(B+'/',{waitUntil:'networkidle'});
  const h = await p.evaluate(() => document.querySelector('#nt-income')?.getAttribute('aria-valuetext'));
  t('home estimator range aria-valuetext (demo entity on load)', /AED 1,316,150 taxable income, Corporate Tax AED 84,704/.test(h||''), h);
  await p.close(); }

// HOME: the hero console and the estimator are one computation. On load both
// show the demo entity (the same figures /platform/corporate-tax/ starts on);
// moving either slider re-runs the other, and the console says whose number
// it is now showing.
{ const nojs = await b.newContext({ javaScriptEnabled:false }); const p1 = await nojs.newPage();
  await p1.goto(B+'/',{waitUntil:'load'});
  const grab = () => ({ run: Object.fromEntries([...document.querySelectorAll('[data-run]')].map(e=>[e.dataset.run,e.textContent.trim()])),
    est: ['income','zero','taxed','tax','current'].map(k=>document.getElementById('nt-out-'+k)?.textContent.trim()).join('/'), mode: document.getElementById('nt-run')?.dataset.mode });
  const ssr = await p1.evaluate(grab); await nojs.close();
  const p = await b.newPage({ viewport:{width:1440,height:900} }); await p.goto(B+'/',{waitUntil:'networkidle'}); await p.waitForTimeout(150);
  const csr = await p.evaluate(grab);
  t('home: hero console + estimate box server-rendered == post-JS (demo entity, 1,316,150 / 84,704)', JSON.stringify(ssr)===JSON.stringify(csr) && csr.run.tax==='84,704' && csr.est==='1,316,150/375,000/941,150/84,704/1,316,150' && csr.mode==='demo', JSON.stringify({ssr,csr}));
  const drive = (id, v) => p.evaluate(([id,v]) => { const s=document.getElementById(id); s.value=String(v); s.dispatchEvent(new Event('input',{bubbles:true})); }, [id, v]);
  await drive('nt-hero-income', 2000000); await p.waitForTimeout(100);
  const a = await p.evaluate(() => ({ ...(()=>{const g={}; for (const e of document.querySelectorAll('[data-run]')) g[e.dataset.run]=e.textContent.trim(); return g;})(), est: document.getElementById('nt-out-tax').textContent.trim(), other: document.getElementById('nt-income').value, mode: document.getElementById('nt-run').dataset.mode, vt: document.getElementById('nt-income').getAttribute('aria-valuetext'), fill: document.getElementById('nt-income').style.getPropertyValue('--nt-dim-fill') }));
  t('home: hero slider -> 2,000,000 re-runs console (146,250, eff. 7.31%), estimate box, estimator slider, and flips to estimate mode', a.taxable==='2,000,000' && a.tax==='146,250' && a.eff==='eff. 7.31%' && a.zero==='(375,000)' && a.est==='146,250' && a.other==='2000000' && a.mode==='estimate' && /income from the slider/.test(a.source) && /AED 2,000,000.*AED 146,250/.test(a.vt) && a.fill==='40%', JSON.stringify(a));
  await drive('nt-income', 300000); await p.waitForTimeout(100);
  const c = await p.evaluate(() => ({ tax: document.querySelector('[data-run=tax]').textContent.trim(), zero: document.querySelector('[data-run=zero]').textContent.trim(), hero: document.getElementById('nt-hero-income').value, est: document.getElementById('nt-out-tax').textContent.trim() }));
  t('home: estimator slider -> 300,000 drives the hero slider back (tax 0, zero band 300,000)', c.tax==='0' && c.zero==='(300,000)' && c.hero==='300000' && c.est==='0', JSON.stringify(c));
  await p.close(); }

// THE DRAWING: frame corners finish drawn (24px) on a single-column hero and
// on the split hero; typed console lines end fully revealed; nothing in the
// hero overflows or overlaps at the widths the split layout spans.
{ for (const [w, r] of [[1440,'/'],[1101,'/'],[1280,'/platform/corporate-tax/'],[1440,'/about/']]) { const p = await b.newPage({ viewport:{width:w,height:900} });
    await p.goto(B+r,{waitUntil:'networkidle'}); await p.waitForTimeout(2200);
    const m = await p.evaluate(() => { const e=document.querySelector('.nt-frame__edge--bottom'); const cs=getComputedStyle(e,'::before'); const tf=cs.transform;
      const copy=document.querySelector('.nt-hero__copy')?.getBoundingClientRect(); const aside=document.querySelector('.nt-hero__aside')?.getBoundingClientRect();
      const body=document.querySelector('.nt-run__body'); const lines=[...document.querySelectorAll('.nt-run__line')].map(l=>getComputedStyle(l).clipPath);
      return { corner: cs.width+'x'+cs.height+((tf==='none'||tf==='matrix(1, 0, 0, 1, 0, 0)')?'':' '+tf), overlap: copy&&aside ? copy.right > aside.left+1 : false, asideRight: aside ? Math.round(aside.right) : null, vw: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth, runClip: body ? body.scrollWidth > body.clientWidth+1 : false, lines: [...new Set(lines)].join('|') }; });
    t(`drawing ${w}px ${r}: corners drawn 24x24, no copy/console overlap, no overflow, console lines fully revealed`, m.corner==='24px x 24px'.replace(' x ','x') && !m.overlap && !m.scroll && !m.runClip && (m.asideRight===null || m.asideRight <= m.vw) && (!m.lines || /^(none|inset\((0(px|%)\s*){1,4}\))$/.test(m.lines)), JSON.stringify(m));
    await p.close(); } }

// REDUCED MOTION on the drawing
{ const c = await b.newContext({ reducedMotion:'reduce' }); const p = await c.newPage(); await p.goto(B+'/',{waitUntil:'networkidle'});
  const m = await p.evaluate(() => ({ corner:getComputedStyle(document.querySelector('.nt-frame__edge--top'),'::before').animationName, dim:getComputedStyle(document.querySelector('.nt-frame__dim'),'::before').animationName,
    line:getComputedStyle(document.querySelector('.nt-run__line')).animationName, cursor:getComputedStyle(document.querySelector('.nt-run__cursor')).animationName }));
  t('reduced motion: frame, dimension line, typed lines and cursor all static', Object.values(m).every(v=>v==='none'), JSON.stringify(m)); await c.close(); }

// CALCULATOR: SSR == CSR and still correct
{ const nojs = await b.newContext({ javaScriptEnabled:false }); const p1 = await nojs.newPage();
  await p1.goto(B+'/platform/corporate-tax/',{waitUntil:'load'});
  const ssr = await p1.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-out]')].map(e=>[e.dataset.out,e.textContent.trim()])));
  const p2 = await b.newPage(); await p2.goto(B+'/platform/corporate-tax/',{waitUntil:'networkidle'}); await p2.waitForTimeout(200);
  const csr = await p2.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-out]')].map(e=>[e.dataset.out,e.textContent.trim()])));
  const mism = Object.keys(ssr).filter(k=>ssr[k]!==csr[k]);
  t('CT calculator: server-rendered == post-JS on all outputs', mism.length===0, mism.join(','));
  await p2.fill('#est-profit','2,000,000'); await p2.fill('#est-addbacks','100,000'); await p2.waitForTimeout(250);
  const a = await p2.evaluate(() => ({ taxable: document.querySelector('[data-out=taxable]').textContent.trim(), tax: document.querySelector('[data-out=tax]').textContent.trim() }));
  t('CT calculator: 2,000,000 + 100,000 -> 2,100,000 / 155,250', a.taxable==='2,100,000'&&a.tax==='155,250', JSON.stringify(a));
  await nojs.close(); await p2.close(); }

// PHONE NAV HAS ITS FINAL SHAPE BEFORE ANY SCRIPT RUNS, and both fallbacks
// work. A slow phone once painted the stacked no-JS menu (a ~900px header)
// and then collapsed it, shifting the page 0.871.
// With JavaScript off there are no scripts, so DOMContentLoaded does not wait
// for the stylesheet and can fire before it arrives; reading styles then sees
// an unstyled button the visitor never sees (CSS blocks the first paint).
// That case waits for 'load'. With scripts present, DOMContentLoaded already
// waits for the stylesheet, so the blocked-script case keeps the early read.
{ const shape = async (ctxOpts, block) => { const ctx = await b.newContext({ viewport:{width:390,height:844}, ...ctxOpts }); const p = await ctx.newPage();
    if (block) await p.route(/Nav\.astro_astro_type_script/, r => r.abort());
    await p.goto(B+'/insights/',{waitUntil: ctxOpts.javaScriptEnabled === false ? 'load' : 'domcontentloaded'});
    const read = () => p.evaluate(() => { const h=document.querySelector('.nt-header').getBoundingClientRect().height; const l=document.querySelector('#nt-menu'); const bt=document.querySelector('.nt-burger');
      return { h: Math.round(h), links: getComputedStyle(l).visibility==='visible' && getComputedStyle(l).position==='static', burger: getComputedStyle(bt).display!=='none' && getComputedStyle(bt).visibility==='visible' }; });
    const early = await read(); let late = early; if (block) { await p.waitForTimeout(4300); late = await read(); }
    await ctx.close(); return { early, late }; };
  const blocked = await shape({}, true);
  t('phone nav: script blocked -> collapsed bar first (<=100px), stacked links revealed after 4s', blocked.early.h<=100 && !blocked.early.links && blocked.late.links && !blocked.late.burger, JSON.stringify(blocked));
  const nojs = await shape({ javaScriptEnabled:false }, false);
  t('phone nav: JavaScript off -> stacked links shown at once, no dead toggle', nojs.early.links && !nojs.early.burger, JSON.stringify(nojs.early)); }

// NO LAYOUT SHIFT ON A THROTTLED PHONE: 6x CPU, slow 3G-ish network, three
// loads per page. CLS must stay under 0.01 every time.
{ const bad = [];
  for (const r of ['/','/insights/first-corporate-tax-return-what-breaks/','/platform/corporate-tax/']) for (let i=0;i<3;i++) {
    const ctx = await b.newContext({ viewport:{width:412,height:823} }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:6}); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:200000,uploadThroughput:93750});
    await p.addInitScript(() => { window.__cls=0; new PerformanceObserver(l=>{ for (const e of l.getEntries()) if(!e.hadRecentInput) window.__cls+=e.value; }).observe({type:'layout-shift',buffered:true}); });
    await p.goto(B+r,{waitUntil:'load'}); await p.waitForTimeout(2500);
    const cls = await p.evaluate(()=>window.__cls); if (cls>=0.01) bad.push(`${r} run${i} CLS ${cls.toFixed(3)}`); await ctx.close(); }
  t('layout shift: CLS < 0.01 on every throttled phone load (3 pages x 3 loads)', bad.length===0, bad.join(' | ')); }

// STACKED CELLS SHARE ONE LEFT EDGE. At phone and tablet widths every cell in
// a collapsed grid must start its content at the same x. The third card of
// the three-column grids once sat 26px in from the first two.
{ const bad = [];
  for (const w of [390, 820]) { const p = await b.newPage({ viewport:{width:w,height:900} });
    for (const r of ['/','/advisory/','/about/','/platform/','/platform/fs-studio/','/services/']) { await p.goto(B+r,{waitUntil:'networkidle'});
      const m = await p.evaluate(() => [...document.querySelectorAll('.nt-cells')].map((g, gi) => {
        const lefts = [...g.children].map(c => Math.round(c.getBoundingClientRect().left + parseFloat(getComputedStyle(c).paddingLeft)));
        const links = [...g.querySelectorAll(':scope > .nt-cell > .nt-link')].filter(a => a.getBoundingClientRect().width > a.parentElement.getBoundingClientRect().width - 2).length;
        return { gi, spread: Math.max(...lefts) - Math.min(...lefts), links }; }));
      for (const g of m) if (g.spread > 1 || g.links > 0) bad.push(`${w}px ${r} grid#${g.gi} spread=${g.spread}px stretchedLinks=${g.links}`); }
    await p.close(); }
  t('stacked cells: one left edge, links hug their text (390 + 820px, 6 routes)', bad.length===0, bad.slice(0,4).join(' | ')); }

// AXE-CORE, the standard automated accessibility engine, WCAG 2.2 A + AA, on
// every route at desktop and phone width. Lighthouse (which runs axe) found
// three issues the hand-written checks above missed: the logo link's spoken
// name, section indices drawn at 75% opacity, and links in prose told apart
// by colour alone. label-content-name-mismatch is off by default in axe
// ("experimental"); Lighthouse enables it, so it is enabled here too.
{ const axeSrc = (await import('node:fs')).readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
  const bad = [];
  for (const vp of [{width:1280,height:900},{width:390,height:844}]) { const p = await b.newPage({ viewport: vp });
    for (const r of ROUTES) { await p.goto(B+r,{waitUntil:'networkidle'}); await p.waitForTimeout(2300); // let load animations finish
      await p.evaluate(axeSrc); // via DevTools, not a <script>: the page's CSP would refuse an inline one
      const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type:'tag', values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa'] }, rules: { 'label-content-name-mismatch': { enabled: true } }, resultTypes:['violations'] })).violations.map(x => `${x.id}(${x.nodes.length}): ${x.nodes[0].target.join(' ')}`));
      for (const x of v) bad.push(`${vp.width}px ${r} ${x}`); }
    await p.close(); }
  t(`axe-core: 0 WCAG 2.2 AA violations on ${ROUTES.length} routes at 1280 and 390px`, bad.length===0, bad.slice(0,5).join(' | ')); }

// SEO: on every indexable page — a title under 60 characters and unique, a
// description of 70-160 characters and unique, an absolute canonical for
// this exact path that og:url repeats, one non-empty h1, share tags, en-AE,
// structured data that parses and carries what the page should (the business
// everywhere, breadcrumbs off the home page, WebSite on the home page,
// Article on posts, Service on advisory groups). The sitemap must list
// exactly the indexable pages; the two hidden pages must say noindex.
{ const HIDDEN = ['/404.html','/contact/sent/']; const INDEXABLE = ROUTES.filter(r => !HIDDEN.includes(r));
  const p = await b.newPage(); const bad = []; const titles = new Map(), descs = new Map();
  for (const r of ROUTES) { await p.goto(B+r,{waitUntil:'domcontentloaded'});
    const m = await p.evaluate(() => { const q=s=>document.querySelector(s); const meta=n=>q(`meta[name="${n}"]`)?.content ?? q(`meta[property="${n}"]`)?.content;
      const ld=[...document.querySelectorAll('script[type="application/ld+json"]')].map(x=>{ try { const j=JSON.parse(x.textContent); return j['@graph'] ? j['@graph'].map(n=>n['@type']) : [j['@type']]; } catch { return ['INVALID']; } }).flat();
      return { title: document.title, desc: meta('description'), canon: q('link[rel=canonical]')?.href, ogUrl: meta('og:url'), ogTitle: meta('og:title'), ogImage: meta('og:image'), card: meta('twitter:card'), robots: meta('robots')||'',
        h1: [...document.querySelectorAll('h1')].map(h=>h.textContent.trim()), lang: document.documentElement.lang, ld }; });
    if (HIDDEN.includes(r)) { if (!/noindex/.test(m.robots)) bad.push(`${r} should be noindex`); continue; }
    const why = [];
    if (!m.title || m.title.length > 60) why.push(`title ${m.title?.length}`);
    if (!m.desc || m.desc.length < 70 || m.desc.length > 160) why.push(`desc ${m.desc?.length}`);
    let cpath = ''; try { const u = new URL(m.canon); cpath = u.pathname; if (u.protocol !== 'https:') why.push('canonical not https'); } catch { why.push('canonical missing'); }
    if (cpath !== r) why.push(`canonical ${cpath}`);
    if (m.ogUrl !== m.canon) why.push('og:url != canonical');
    if (!m.ogTitle || !/^https:\/\//.test(m.ogImage||'') || m.card !== 'summary_large_image') why.push('share tags');
    if (m.h1.length !== 1 || !m.h1[0]) why.push(`h1 x${m.h1.length}`);
    if (m.lang !== 'en-AE') why.push(`lang ${m.lang}`);
    if (/noindex/.test(m.robots)) why.push('noindex on an indexable page');
    if (m.ld.includes('INVALID')) why.push('JSON-LD does not parse');
    if (!m.ld.includes('AccountingService')) why.push('no AccountingService');
    if (r !== '/' && !m.ld.includes('BreadcrumbList')) why.push('no BreadcrumbList');
    if (r === '/' && !m.ld.includes('WebSite')) why.push('no WebSite');
    // Posts carry Article; the brief's index is a CollectionPage of them.
    if (/^\/insights\/.+\/$/.test(r) && r !== '/insights/regulatory-brief/' && !m.ld.includes('Article')) why.push('no Article');
    if (r === '/insights/regulatory-brief/' && !m.ld.includes('CollectionPage')) why.push('no CollectionPage');
    if (/^\/advisory\/.+\/$/.test(r) && !m.ld.includes('Service')) why.push('no Service');
    if (titles.has(m.title)) why.push(`title duplicates ${titles.get(m.title)}`); titles.set(m.title, r);
    if (descs.has(m.desc)) why.push(`description duplicates ${descs.get(m.desc)}`); descs.set(m.desc, r);
    if (why.length) bad.push(`${r}: ${why.join(', ')}`); }
  const xml = await (await p.request.get(B+'/sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x => new URL(x[1]).pathname).sort();
  const want = [...INDEXABLE].sort();
  if (JSON.stringify(locs) !== JSON.stringify(want)) bad.push(`sitemap lists [${locs.filter(x=>!want.includes(x))}] extra, [${want.filter(x=>!locs.includes(x))}] missing`);
  t(`SEO: titles, descriptions, canonicals, h1, share tags, structured data on ${INDEXABLE.length} pages; sitemap exact; hidden pages noindex`, bad.length===0, bad.slice(0,5).join(' | '));
  await p.close(); }

// REDUCED MOTION
{ const c = await b.newContext({ reducedMotion:'reduce' }); const p = await c.newPage(); await p.goto(B+'/',{waitUntil:'networkidle'});
  const m = await p.evaluate(() => ({ grid:getComputedStyle(document.querySelector('.nt-grid')).animationName, pulse:getComputedStyle(document.querySelector('.nt-pulse')).animationName }));
  t('reduced motion: grid and pulse animations off', m.grid==='none'&&m.pulse==='none', JSON.stringify(m)); await c.close(); }

// MOBILE DRAWER (core behaviours)
{ const p = await b.newPage({ viewport:{width:390,height:780}, hasTouch:true }); await p.goto(B+'/',{waitUntil:'networkidle'});
  const bb = await p.locator('.nt-burger').boundingBox();
  t('mobile: toggle visible, >=44x44, collapsed', !!bb&&bb.width>=44&&bb.height>=44&&await p.locator('.nt-burger').getAttribute('aria-expanded')==='false');
  await p.locator('.nt-burger').click();
  t('mobile: opens, menu visible, scroll locked', await p.locator('.nt-burger').getAttribute('aria-expanded')==='true'&&await p.locator('#nt-menu').isVisible()&&await p.evaluate(()=>getComputedStyle(document.body).overflow==='hidden'));
  const subExp = await p.evaluate(() => [...document.querySelectorAll('.nt-nav__item > a[aria-haspopup]')].every(a=>a.getAttribute('aria-expanded')==='true'));
  t('mobile: inline submenus report aria-expanded=true', subExp);
  await p.keyboard.press('Escape');
  t('mobile: Escape closes and restores scroll', await p.locator('.nt-burger').getAttribute('aria-expanded')==='false'&&await p.evaluate(()=>getComputedStyle(document.body).overflow!=='hidden'));
  const skip = await p.evaluate(()=>Math.round(document.querySelector('.nt-skip').getBoundingClientRect().height));
  await p.close(); t('skip link >= 44px tall', skip>=44, skip+'px'); }

// TEXT CONTRAST across all routes (walked-up backgrounds; skips transparent text)
{ const p = await b.newPage({ viewport:{width:1280,height:900} }); const bad=new Map();
  for (const r of ROUTES) { await p.goto(B+r,{waitUntil:'networkidle'});
    const rows = await p.evaluate(() => { const A=s=>{const m=s.match(/rgba?\([^)]*,\s*([\d.]+)\s*\)/);return m?Number(m[1]):1;};
      const RGB=s=>{const m=s.match(/\d+(\.\d+)?/g);return m?m.slice(0,3).map(Number):null;};
      const L=c=>{const s=c.map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});return .2126*s[0]+.7152*s[1]+.0722*s[2];};
      const CR=(a,b)=>{const[x,y]=[L(a),L(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05);};
      const BG=el=>{let n=el;while(n&&n!==document.documentElement){const c=getComputedStyle(n).backgroundColor;if(c&&c!=='transparent'&&A(c)>0)return RGB(c);n=n.parentElement;}return[255,255,255];};
      const out=[]; for (const el of document.querySelectorAll('*')) { const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!own) continue;
        const rc=el.getBoundingClientRect(); if(!rc.width||!rc.height) continue; const cs=getComputedStyle(el);
        if(cs.visibility==='hidden'||cs.display==='none'||Number(cs.opacity)===0||A(cs.color)===0) continue;
        const fg=RGB(cs.color), bg=BG(el), size=parseFloat(cs.fontSize), w=Number(cs.fontWeight)||400; const large=size>=24||(size>=18.66&&w>=700);
        const req=large?3:4.5, ratio=CR(fg,bg); if(ratio<req) out.push(`${el.tagName.toLowerCase()}.${(typeof el.className==='string'?el.className:'').split(/\s+/)[0]} ${ratio.toFixed(2)}<${req}`); }
      return out; });
    for (const x of rows) bad.set(x, r); }
  t(`text contrast: 0 failing pairs on ${ROUTES.length} routes`, bad.size===0, [...bad.entries()].slice(0,5).map(([k,v])=>`${v} ${k}`).join(' | ')); await p.close(); }

// LINKS
{ const p = await b.newPage(); const seen=new Set(); const broken=[];
  for (const r of ROUTES) { await p.goto(B+r,{waitUntil:'domcontentloaded'});
    const hrefs = await p.evaluate(()=>[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>h&&!/^(https?:|mailto:|tel:)/.test(h)));
    for (const h of hrefs) { const u=new URL(h,B+r); if(seen.has(u.href)) continue; seen.add(u.href);
      const res=await p.request.get(u.href).catch(()=>null); if(!res||res.status()>=400){broken.push(`${r} -> ${h}`);continue;}
      if(u.hash){ const html=await res.text(); if(!new RegExp(`id=["']${u.hash.slice(1)}["']`).test(html)) broken.push(`${r} -> ${h} (anchor)`); } } }
  t(`links: all ${seen.size} internal links/anchors resolve`, broken.length===0, broken.slice(0,4).join(' | ')); await p.close(); }

// SMALL BUSINESS RELIEF CHECK — the rules, then the page that runs them.
// The rules module is plain TypeScript with no DOM, so Node imports it
// directly (type stripping, Node 22.18+).
{ const { checkSbr } = await import('../../src/lib/sbr.ts');
  const ok = { periodEnd:'2026-12-31', revenue:2_400_000, earlier:'yes', resident:true, qfzp:false, mne:false, loss:false };
  const cases = [
    ['all conditions met', ok, 'available'],
    ['revenue exactly AED 3,000,000 is within', { ...ok, revenue:3_000_000 }, 'available'],
    ['revenue AED 3,000,001 is over', { ...ok, revenue:3_000_001 }, 'not-available'],
    ['an earlier period over the threshold', { ...ok, earlier:'no' }, 'not-available'],
    ['first tax period', { ...ok, earlier:'first' }, 'available'],
    ['period ending 31 December 2029 is the last', { ...ok, periodEnd:'2029-12-31' }, 'available'],
    ['period ending 1 January 2030 is out', { ...ok, periodEnd:'2030-01-01' }, 'not-available'],
    ['period ending before the regime', { ...ok, periodEnd:'2023-05-31' }, 'not-available'],
    ['non-resident', { ...ok, resident:false }, 'not-available'],
    ['Qualifying Free Zone Person', { ...ok, qfzp:true }, 'not-available'],
    ['multinational group member', { ...ok, mne:true }, 'not-available'],
    ['one question unanswered', { ...ok, mne:null }, 'incomplete'],
    ['blank form', { periodEnd:'', revenue:null, earlier:null, resident:null, qfzp:null, mne:null, loss:null }, 'incomplete'],
    ['a failure outranks open questions', { periodEnd:'', revenue:3_500_000, earlier:null, resident:null, qfzp:null, mne:null, loss:null }, 'not-available'],
  ];
  const wrong = cases.filter(([, input, want]) => checkSbr(input).status !== want).map(([n, input, want]) => `${n}: ${checkSbr(input).status}, wanted ${want}`);
  const lossNote = checkSbr({ ...ok, loss:true }).consequences.some((c) => /forfeit/.test(c));
  t(`SBR rules: ${cases.length} cases (threshold edges, cumulative test, 2029 end date, exclusions) + loss cost note`, wrong.length===0 && lossNote, wrong.join(' | '));

  const p = await b.newPage({ viewport:{width:1280,height:900} }); const errs=[]; p.on('pageerror', e => errs.push(e.message));
  await p.goto(B+'/platform/small-business-relief-check/',{waitUntil:'networkidle'});
  const h0 = await p.textContent('[data-sbr-headline]');
  await p.fill('#sbr-period-end','2026-12-31'); await p.fill('#sbr-revenue','2400000');
  for (const [n, v] of [['earlier','yes'],['resident','yes'],['qfzp','no'],['mne','no'],['loss','yes']]) await p.check(`input[name="${n}"][value="${v}"]`);
  await p.locator('#sbr-revenue').blur(); await p.waitForTimeout(700);
  const a = await p.evaluate(() => ({ status: document.querySelector('[data-sbr-status]').dataset.sbrStatus, head: document.querySelector('[data-sbr-headline]').textContent,
    rev: document.querySelector('#sbr-revenue').value, cost: !document.querySelector('[data-sbr-cost]').hidden, forfeit: /forfeit/.test(document.querySelector('[data-sbr-consequences]').textContent),
    live: document.querySelector('#sbr-live').getAttribute('aria-live'), said: document.querySelector('#sbr-live').textContent }));
  await p.check('input[name="earlier"][value="no"]'); await p.waitForTimeout(700);
  const n = await p.evaluate(() => ({ status: document.querySelector('[data-sbr-status]').dataset.sbrStatus, mark: document.querySelector('[data-sbr-test="earlier"] [data-sbr-mark]').textContent, cost: document.querySelector('[data-sbr-cost]').hidden }));
  await p.click('.sbr__reset-btn'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => document.querySelector('[data-sbr-status]').dataset.sbrStatus);
  t('SBR page: blank on load; answers -> available with loss cost; earlier period over -> not available; clear resets; live region polite; no errors',
    /6 of 6 questions/.test(h0) && a.status==='available' && a.rev==='2,400,000' && a.cost && a.forfeit && a.live==='polite' && /appears to be available/.test(a.said)
    && n.status==='not-available' && n.mark==='Not met' && n.cost && r==='incomplete' && errs.length===0, JSON.stringify({ h0, a, n, r, errs }));
  await p.close(); }

// PEOPLE, BYLINES, WHATSAPP
{ const p = await b.newPage({ viewport:{width:1280,height:900} });
  await p.goto(B+'/about/',{waitUntil:'networkidle'});
  // The photo is lazy-loaded below the fold: bring it into view first.
  await p.locator('#mansur-kothambawala img').scrollIntoViewIfNeeded();
  await p.waitForFunction(() => { const i = document.querySelector('#mansur-kothambawala img'); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 5000 }).catch(() => {});
  const a = await p.evaluate(() => { const ld=[...document.querySelectorAll('script[type="application/ld+json"]')].map(x=>JSON.parse(x.textContent));
    const person = ld.flatMap(j => j['@graph'] ?? [j]).find(n => n['@type']==='Person'); const org = ld.find(j => j['@type']==='AccountingService');
    const img = document.querySelector('#mansur-kothambawala img');
    return { person: person?.name, cred: person?.honorificSuffix, founder: org?.founder?.[0]?.['@id'], id: person?.['@id'],
      avif: !!document.querySelector('#mansur-kothambawala source[type="image/avif"]'), loaded: !!img && img.complete && img.naturalWidth > 0, alt: img?.alt, h: img?.getAttribute('height') }; });
  t('about: profile with photo (AVIF/WebP, sized), Person JSON-LD, organisation names the founder by the same @id',
    a.person==='Mansur Kothambawala' && a.cred==='FCCA' && a.founder===a.id && a.avif && a.loaded && /Mansur Kothambawala/.test(a.alt||'') && a.h==='531', JSON.stringify(a));
  await p.goto(B+'/insights/small-business-relief-extended-to-2029/',{waitUntil:'domcontentloaded'});
  const by = await p.evaluate(() => { const art = [...document.querySelectorAll('script[type="application/ld+json"]')].map(x=>JSON.parse(x.textContent)).find(j=>j['@type']==='Article');
    const link = document.querySelector('a.nt-byline__author'); return { type: art?.author?.['@type'], url: art?.author?.url, href: link?.getAttribute('href'), rel: link?.rel, text: link?.textContent }; });
  t('articles: byline links to the profile (rel=author); Article author is the Person', by.type==='Person' && /\/about\/#mansur-kothambawala$/.test(by.url||'') && by.href==='/about/#mansur-kothambawala' && by.rel==='author' && /FCCA/.test(by.text||''), JSON.stringify(by));
  const wa = [];
  for (const r of ['/','/contact/']) { await p.goto(B+r,{waitUntil:'domcontentloaded'}); wa.push(await p.evaluate(() => [...document.querySelectorAll('a[href^="https://wa.me/"]')].map(x=>x.getAttribute('href')))); }
  const scripts = await p.evaluate(() => [...document.scripts].map(s=>s.src).filter(s=>s && !s.startsWith(location.origin)));
  t('WhatsApp: plain wa.me links in the footer and on /contact/, same number as tel:, no third-party script', wa[0].length>=1 && wa[1].length>=2 && wa.flat().every(h=>/^https:\/\/wa\.me\/971529742697(\?text=[^"]+)?$/.test(h)) && scripts.length===0, JSON.stringify({ wa, scripts }));
  await p.close(); }

// VAT CALCULATOR — the arithmetic (in whole fils), then the page.
{ const { computeVat } = await import('../../src/lib/vat.ts');
  const eq = (r, n, v, g) => r && r.net === n && r.vat === v && r.gross === g;
  const cases = [
    ['add 1,000', computeVat(1000, 'add'), 1000, 50, 1050],
    ['extract 1,050', computeVat(1050, 'extract'), 1000, 50, 1050],
    ['extract 100 (one twenty-first, rounded)', computeVat(100, 'extract'), 95.24, 4.76, 100],
    ['add 99.99 (half up to the fils)', computeVat(99.99, 'add'), 99.99, 5, 104.99],
    ['add 0', computeVat(0, 'add'), 0, 0, 0],
  ];
  const wrong = cases.filter(([, r, n, v, g]) => !eq(r, n, v, g)).map(([name, r]) => `${name}: ${JSON.stringify(r)}`);
  if (computeVat(-5, 'add') !== null || computeVat(null, 'add') !== null) wrong.push('negative or blank should give null');
  const p = await b.newPage({ viewport:{width:1280,height:900} }); const errs=[]; p.on('pageerror', e => errs.push(e.message));
  await p.goto(B+'/tools/vat-calculator/',{waitUntil:'networkidle'});
  const ssr = await p.evaluate(() => [...document.querySelectorAll('[data-vat]')].map(e => e.textContent.trim()).join('|'));
  await p.fill('#vat-amount','2,100'); await p.check('input[name="mode"][value="extract"]'); await p.waitForTimeout(800);
  const out = await p.evaluate(() => ({ cells: [...document.querySelectorAll('[data-vat]')].map(e => e.textContent.trim()).join('|'), said: document.querySelector('[data-live-status]')?.textContent, live: document.querySelector('[data-live-status]')?.getAttribute('aria-live') }));
  await p.fill('#vat-amount','-3'); await p.waitForTimeout(200);
  const bad = await p.evaluate(() => !document.querySelector('[data-vat-error]').hidden);
  t(`VAT calculator: ${cases.length} arithmetic cases in fils; page renders 1,000 → 50 → 1,050 before JS, 2,100 incl. → 2,000 + 100, spoken summary, negative flagged, no errors`,
    wrong.length===0 && ssr==='1,000.00|50.00|1,050.00' && out.cells==='2,000.00|100.00|2,100.00' && /Net AED 2,000\.00\. VAT AED 100\.00\. Total AED 2,100\.00/.test(out.said||'') && out.live==='polite' && bad && errs.length===0,
    JSON.stringify({ wrong, ssr, out, bad, errs }));
  await p.close(); }

// FIXED FEES — one source. Every amount a service page shows must be one the
// fees page lists, each service page must offer its fee in structured data,
// and each group-page section with a dedicated page must link to it.
{ const p = await b.newPage(); const bad = [];
  await p.goto(B+'/fees/',{waitUntil:'domcontentloaded'});
  const listed = await p.evaluate(() => [...document.querySelectorAll('.nt-fees tbody td.nt-fig')].map(td => td.textContent.trim()));
  if (listed.length < 6) bad.push(`fees table has ${listed.length} rows`);
  const amounts = new Set(listed);
  for (const r of ROUTES.filter(r => /^\/advisory\/[^/]+\/[^/]+\/$/.test(r))) {
    await p.goto(B+r,{waitUntil:'domcontentloaded'});
    const m = await p.evaluate(() => ({
      shown: [...document.querySelectorAll('.nt-svc__fee-amount')].map(e => e.textContent.trim()),
      offers: [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(x => { const j = JSON.parse(x.textContent); return (j['@graph'] ?? [j]); }).filter(n => n['@type']==='Service').flatMap(n => n.offers ?? []).length,
      faq: [...document.querySelectorAll('script[type="application/ld+json"]')].some(x => /FAQPage/.test(x.textContent)),
      token: /\{fee:/.test(document.body.innerHTML) }));
    for (const s of m.shown) { const base = s.replace(/ (per return|a month)$/, ''); if (!amounts.has(base)) bad.push(`${r} shows ${s}, not on /fees/`); }
    if (!m.shown.length || m.offers !== m.shown.length) bad.push(`${r}: ${m.shown.length} fees shown, ${m.offers} offers`);
    if (!m.faq) bad.push(`${r}: no FAQPage`);
    if (m.token) bad.push(`${r}: unfilled {fee:} token`); }
  await p.goto(B+'/advisory/tax/',{waitUntil:'domcontentloaded'});
  const deep = await p.evaluate(() => [...document.querySelectorAll('.nt-svc__deeplinks a')].map(a => a.getAttribute('href')));
  for (const want of ['/advisory/tax/corporate-tax-registration/','/advisory/tax/corporate-tax-return/','/advisory/tax/vat-registration/','/advisory/tax/vat-return-filing/']) if (!deep.includes(want)) bad.push(`/advisory/tax/ does not link ${want}`);
  t('fixed fees: every service-page amount is on /fees/, each is a structured-data offer, FAQPage present, no unfilled tokens, group page links its dedicated pages', bad.length===0, bad.slice(0,5).join(' | '));
  await p.close(); }

await b.close();
let fails=0; for (const [n,ok,d] of R) { if(!ok) fails++; console.log(`${ok?'PASS':'FAIL'}  ${n}${!ok&&d?'\n        '+d:''}`); }
console.log(`\n${R.length} checks, ${fails} failed`); process.exit(fails?1:0);
