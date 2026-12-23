/** What the browser scripts share: the address under test, the browser, a
 *  limit on how many pages are open at once, and the list of checks. */
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';

// Playwright resolves from node_modules when installed locally; set
// PLAYWRIGHT_PKG to an absolute path where it is only available globally.
// require() resolves a directory through its package.json, import() does not.
const pw = process.env.PLAYWRIGHT_PKG ? createRequire(import.meta.url)(process.env.PLAYWRIGHT_PKG) : await import('playwright');
const chromium = pw.chromium ?? pw.default?.chromium;

/** dist/ behind serve-with-csp.py, or a deployed site: VERIFY_BASE=https://… */
export const BASE = (process.env.VERIFY_BASE ?? 'http://127.0.0.1:4322').replace(/\/$/, '');
export const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost)(:|$)/.test(BASE);

export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    ...(!LOCAL && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
  });

/** Runs jobs with at most `size` going at once. */
export function limit(size) {
  let free = size;
  const queue = [];
  return async (job) => {
    if (free > 0) free -= 1;
    else await new Promise((go) => queue.push(go));
    try {
      return await job();
    } finally {
      const next = queue.shift();
      if (next) next();
      else free += 1;
    }
  };
}

export const browser = await launch();
/** Most of a page's time here is spent waiting, so two pages to a core. */
const slot = limit(availableParallelism() * 2);

/** Opens a page in a fresh context, hands it over, and always closes it. */
export const withPage = (options, job) =>
  slot(async () => {
    const context = await browser.newContext(options);
    try {
      return await job(await context.newPage(), context);
    } finally {
      await context.close();
    }
  });

/** Loads a page and waits until it is quiet: fonts in, scripts run. The wait
 *  is on this side, because a page with JavaScript off runs no timers. */
export async function visit(page, path) {
  const response = await page.goto(BASE + path, { waitUntil: 'load' });
  for (let i = 0; i < 100 && !(await page.evaluate(() => document.fonts.status === 'loaded')); i += 1) await page.waitForTimeout(20);
  await page.waitForTimeout(60);
  return response;
}

/** Waits until the page has finished reacting: a few frames drawn, and every
 *  animation that has an end has reached it. Use this and until() rather than
 *  a fixed wait, which is too short on a busy machine and wasted on a quick one. */
export const still = (page) =>
  page.evaluate(async () => {
    const frames = async (n) => {
      for (let i = 0; i < n; i += 1) await new Promise((go) => requestAnimationFrame(go));
    };
    const ending = () => document.getAnimations().filter((a) => a.playState === 'running' && Number.isFinite(a.effect.getComputedTiming().endTime));
    const late = performance.now() + 8000;
    await frames(3);
    while (ending().length && performance.now() < late) {
      await Promise.race([Promise.allSettled(ending().map((a) => a.finished)), new Promise((go) => setTimeout(go, 1000))]);
      await frames(2);
    }
  });

/** Reads again and again until the answer is the one hoped for, or five
 *  seconds pass. Returns the last answer either way, for the check to judge. */
export async function until(read, ok) {
  const late = Date.now() + 5000;
  for (;;) {
    const got = await read();
    if (ok(got) || Date.now() > late) return got;
    await new Promise((go) => setTimeout(go, 50));
  }
}

/** Takes every running animation to its end; the endless ones are stopped.
 *  Twice, because one animation finishing can start another. */
export async function settle(page) {
  for (let pass = 0; pass < 2; pass += 1) {
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        try {
          animation.finish();
        } catch {
          animation.cancel();
        }
      }
    });
    await page.waitForTimeout(40);
  }
}

/* ---------- the checks ---------- */

const checks = [];
/** A block that takes longer than this has hung, and is reported as such. */
const LONGEST = 90_000;
/** Registers a block of checks. `t(name, ok, detail)` records one result.
 *  `alone` blocks run by themselves at the end: they measure time. */
export const check = (job, { alone = false } = {}) => checks.push({ job, alone });

export async function run() {
  const began = Date.now();
  const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null;
  const results = checks.map(() => []);
  const start = async ({ job }, i) => {
    let timer;
    const tooLong = new Promise((_, stop) => {
      timer = setTimeout(() => stop(new Error(`not finished after ${LONGEST / 1000} s`)), LONGEST);
    });
    const report = (name, ok, detail = '') => results[i].push([name, Boolean(ok), detail]);
    try {
      await Promise.race([job(report), tooLong]);
    } catch (error) {
      report(`block ${i + 1} stopped before it finished`, false, String(error?.message ?? error).split('\n')[0]);
    } finally {
      clearTimeout(timer);
    }
  };
  await Promise.all(checks.map((one, i) => (one.alone ? null : start(one, i))));
  for (const [i, one] of checks.entries()) if (one.alone) await start(one, i);
  await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 3000))]);

  const all = results.flat().filter(([name]) => !only || only.test(name));
  for (const [name, ok, detail] of all) console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
  const failed = all.filter(([, ok]) => !ok).length;
  console.log(`\n${all.length} checks, ${failed} failed, ${Math.round((Date.now() - began) / 1000)} s against ${BASE}`);
  process.exit(failed ? 1 : 0);
}
