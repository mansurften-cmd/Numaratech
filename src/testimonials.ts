// Testimonials. EMPTY until a real client or partner supplies one.
//
// Every quote must be the person's own words, approved by them in writing,
// with that approval recorded in `consent`. It may be shown without a name
// or role — words only — where the person or the owner prefers. It must
// never be invented, written for a client who has not approved it, or
// edited beyond trimming. (UAE consumer protection law and the ACCA code
// both treat a made-up endorsement as misleading.)
//
// Sections that show testimonials render nothing while this list is empty.
// No review structured data is emitted: Google ignores reviews a business
// publishes about itself, and marking them up risks a manual action.

export type Testimonial = {
  quote: string;
  /** Optional. Leave out to show the words only, e.g. at the client's
   *  request; or a role without a name, e.g. "COO, UK advisory firm". */
  attribution?: string;
  /** Who approved it, how and when, e.g. "Client, by email, 8 December
   *  2026". Never shown on the site; kept so the approval can be found. */
  consent: string;
};

export const TESTIMONIALS: Testimonial[] = [];
