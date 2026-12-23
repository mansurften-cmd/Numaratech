/** A fingerprint of how every element on every page is styled, on screen and in
 *  print. Take one before a change to the CSS and one after: the difference is
 *  exactly what the change did. Usage: node scripts/verify/snapshot.mjs out.json
 *
 *  Motion is off and the media is set before the page loads, or two runs of
 *  the same page would differ. */
import { writeFileSync } from 'node:fs';
import { browser, visit, withPage } from './lib.mjs';
import { ROUTES } from './routes.mjs';

const PROPERTIES = [
  'display', 'position', 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing',
  'text-transform', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-bottom', 'border-top-width',
  'border-bottom-width', 'border-color', 'visibility', 'opacity', 'width', 'height', 'gap', 'grid-template-columns', 'outline-style', 'white-space', 'animation-name',
];
const STILL = '*,*::before,*::after{transition:none!important;animation:none!important}';

const out = {};
await Promise.all(
  [1280, 390].flatMap((width) =>
    ROUTES.flatMap((route) =>
      ['screen', 'print'].map((media) =>
        withPage({ viewport: { width, height: 900 } }, async (page) => {
          await page.emulateMedia({ media });
          await visit(page, route);
          await page.addStyleTag({ content: STILL });
          await page.waitForTimeout(100);
          out[`${width}:${media}:${route}`] = await page.evaluate(
            (properties) =>
              [...document.querySelectorAll('body *')].map((el, i) => {
                const style = getComputedStyle(el);
                const classes = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
                return `${i}:${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${classes}|${properties.map((p) => style.getPropertyValue(p)).join(';')}`;
              }),
            PROPERTIES
          );
        })
      )
    )
  )
);
await browser.close();
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(process.argv[2], JSON.stringify(sorted));
console.log(`${Object.keys(sorted).length} page views, ${Object.values(sorted).reduce((n, rows) => n + rows.length, 0)} elements`);
