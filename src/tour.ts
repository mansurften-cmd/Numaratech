// Platform screenshots. EMPTY until the owner supplies real ones.
//
// Each entry is a screenshot of the actual product, saved in public/tour/
// (PNG or WebP, at least 1600px wide, with any client data removed or
// replaced by the demo entity). The product page shows its screenshots as
// a short tour once there is at least one; until then nothing renders. A
// listed file that is missing fails the build, so a broken image can never
// ship.

export type Screenshot = {
  product: 'corporate-tax' | 'fs-studio';
  /** Path under public/, e.g. '/tour/ct-computation.png'. */
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
};

export const SCREENSHOTS: Screenshot[] = [];

export const screenshotsFor = (product: Screenshot['product']) =>
  SCREENSHOTS.filter((shot) => shot.product === product);
