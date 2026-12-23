/** A picture of every page, to look at: full length, as a phone and as a
 *  desktop. Usage: node scripts/verify/shots.mjs <folder> [route …]
 *
 *  The suite proves the things someone thought to test. A person looking finds
 *  the rest, so look through these after any change to the styles. */
import { mkdirSync } from 'node:fs';
import { browser, settle, visit, withPage } from './lib.mjs';
import { ROUTES } from './routes.mjs';

const [folder, ...only] = process.argv.slice(2);
if (!folder) throw new Error('Say where to put them: node scripts/verify/shots.mjs <folder>');
mkdirSync(folder, { recursive: true });
const name = (route) => route.replace(/^\/|\/$/g, '').replace(/[/.]/g, '-') || 'home';

await Promise.all(
  (only.length ? only : ROUTES).flatMap((route) =>
    [
      ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
      ['desktop', { viewport: { width: 1280, height: 900 } }],
    ].map(([kind, options]) =>
      withPage({ ...options, reducedMotion: 'reduce' }, async (page) => {
        await visit(page, route);
        // Pictures below the fold load only when they are near.
        await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; }));
        await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 5000 }).catch(() => {});
        await settle(page);
        await page.screenshot({ path: `${folder}/${name(route)}-${kind}.png`, fullPage: true });
      })
    )
  )
);
await browser.close();
console.log(`pictures of ${only.length || ROUTES.length} pages in ${folder}`);
