/** Can a page be read and used by everyone: axe-core, and contrast measured on
 *  the page itself. site.mjs asks it of every page as it loads; layout.mjs asks
 *  it again of pages in use, because a message that appears only when something
 *  goes wrong is the one that has to be seen. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** axe-core, the standard engine, WCAG 2.2 A and AA. label-content-name-mismatch
 *  is off by default there; Lighthouse turns it on, so it is on here. */
export async function accessibility(page) {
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
export function weakText() {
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
