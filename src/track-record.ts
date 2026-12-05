// The practice's track record, shown on the home page and the partner page.
//
// Counted on 5 December 2026 from the practice's own Payment Tracker in
// Notion: rows dated 2026, tagged with the work done, and marked Done.
// Counted conservatively — rows without a work tag are left out, a row
// covering several returns counts once, and two rows that may be the same
// client count once — so every figure is "at least". Work outside the UAE
// (an Indian income tax return) is excluded. Update the figures and `asAt`
// together, from the same source.

export const TRACK_RECORD = {
  /** The last date the counts cover. */
  asAt: '30 November 2026',
  year: 2026,
  items: [
    { value: 19, label: 'clients served' },
    { value: 5, label: 'Corporate Tax registrations' },
    { value: 7, label: 'Corporate Tax returns' },
    { value: 3, label: 'VAT registrations' },
    { value: 10, label: 'VAT returns' },
  ],
} as const;
