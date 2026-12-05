// Testimonials. EMPTY until the owner supplies real ones.
//
// Each needs the person's written consent to be quoted, recorded below in
// `consent`. A quote may be attributed by role alone ("COO, UK advisory
// firm") where the person prefers not to be named — but never invented,
// edited beyond trimming, or attributed to someone who did not say it.
// Sections that show testimonials render nothing while this list is empty.
// No review structured data is emitted: Google ignores reviews a business
// publishes about itself, and marking them up risks a manual action.

export type Testimonial = {
  quote: string;
  name: string;
  role: string;
  /** How and when consent was given, e.g. "Email, 6 December 2026". */
  consent: string;
};

export const TESTIMONIALS: Testimonial[] = [];
