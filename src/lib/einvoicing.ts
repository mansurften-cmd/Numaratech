/**
 * UAE e-invoicing: who is in scope, by when, and what missing the date costs.
 * The one place these facts live. The landing page's console, the e-invoicing
 * check, the service page, the checklist article and the calendar files all
 * read them from here.
 *
 * No DOM and no imports, so the same rules run at build time, in the page
 * scripts and in scripts/test/einvoicing.test.mjs.
 *
 * The rules, from the decisions in SOURCES (checked on CHECKED_ON):
 *
 *   1. Dates follow revenue, "the gross income earned by a Person during the
 *      most recent Accounting Period" (MD 244 of 2025, as amended by MD 66 of
 *      2026). Nothing official says how a business with no completed period
 *      is treated, so nothing here does either.
 *   2. VAT registration makes no difference to a company: the system applies
 *      "notwithstanding their VAT registration status" (MD 243 of 2025).
 *   3. An individual who is not a taxable person for VAT (not registered, and
 *      not required to be) is excluded (MD 269 of 2026, December 2026).
 *   4. Sales to consumers are outside for now, and so is a person engaged
 *      only in them (MD 244, Article 5(2)). But the Federal Tax Authority's
 *      and the Ministry's guidance both say a person who receives goods or
 *      services from other businesses is engaged in business transactions
 *      "even if all its supplies are business-to-consumer", and so has to
 *      appoint a provider. A consumer-only seller is therefore outside only
 *      if it buys nothing from other businesses.
 *   5. Penalties are quoted, not calculated: Cabinet Decision 173 of 2026
 *      leaves room for argument about how the months are counted.
 */

/** The day the facts below were last checked against the official sources. */
export const CHECKED_ON = '23 December 2026';

export type RevenueBand = 'under50' | 'over50';

export type Phase = {
  who: string;
  /** ISO dates: the last day to appoint a provider, and the go-live day. */
  provider: string;
  live: string;
};

export const PHASES: Record<RevenueBand | 'government', Phase> = {
  over50: { who: 'Revenue of AED 50 million or more', provider: '2026-10-30', live: '2027-01-01' },
  under50: { who: 'Revenue below AED 50 million', provider: '2027-03-31', live: '2027-07-01' },
  government: { who: 'Government entities', provider: '2027-03-31', live: '2027-10-01' },
};

/** Cabinet Decision No. 173 of 2026, in AED. */
export const PENALTY = {
  /** For not implementing the system, including not appointing a provider. */
  first: 5_000,
  /** For each month, or part of one, that it continues. */
  monthly: 5_000,
  /** The most in any twelve consecutive months. */
  cap: 50_000,
  /** For each invoice or credit note not issued and sent through the system. */
  invoice: 100,
  /** The most for those in one calendar month. */
  invoiceCap: 5_000,
  /** For each day the provider is told late of a change to registered data. */
  data: 250,
  /** The most for that in one calendar month. */
  dataCap: 5_000,
} as const;

export const SOURCES = {
  md243: {
    label: 'Ministerial Decision No. 243 of 2025 on the Electronic Invoicing System',
    href: 'https://mof.gov.ae/wp-content/uploads/2025/09/Ministerial-Decision-no.-243-of-2025-on-the-Electronic-Invoicing-System.pdf',
  },
  md244: {
    label: 'Ministerial Decision No. 244 of 2025 on its implementation, as amended',
    href: 'https://tax.gov.ae/Datafolder/Files/Pdf/2026/legislation/Ministerial%20Decision%20No.%20244%20of%202025%20on%20The%20Implementation%20of%20the%20Electronic%20Invoicing%20System%20-%20publishing%20-%2007%202026.pdf',
  },
  md269: {
    label: 'Ministerial Decision No. 269 of 2026 (exclusions added in December 2026)',
    href: 'https://mof.gov.ae/wp-content/uploads/2026/12/Ministerial-Decision-No.-269-of-2026-amending-MD-No.-243-of-2025-En.pdf',
  },
  cd173: {
    label: 'Cabinet Decision No. 173 of 2026 (penalties)',
    href: 'https://mof.gov.ae/wp-content/uploads/2026/10/Cabinet-Decision-No.-173-of-2026-On-the-Violations-and-Administrative-Penalties-Resulting-from-Violation-of-the-Legislation-Regulating-the-Electronic-Invoicing-System_En.pdf',
  },
  guidelines: {
    label: 'UAE Electronic Invoicing Guidelines, Ministry of Finance',
    href: 'https://mof.gov.ae/wp-content/uploads/2026/10/UAE-Electronic-Invoicing-Guidelines_En.pdf',
  },
  fta: {
    label: 'UAE e-invoicing questions and answers, Federal Tax Authority',
    href: 'https://tax.gov.ae/en/content/uae.einvoicing.aspx',
  },
} as const;

/* ---------- dates ---------- */

/** "2027-03-31" as "31 March 2027". */
export const longDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`)
  );

/** "2027-03-31" as "31 Mar", for the timeline. */
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** Today's date in Dubai, as YYYY-MM-DD, wherever the visitor is. */
export const dubaiToday = (now: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Whole days from one date to another; negative once it has passed. */
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "98 days left", "1 day left", "today", "passed 54 days ago". */
export function timeLeft(iso: string, today: string): string {
  const days = daysBetween(today, iso);
  if (days === 0) return 'today';
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
  return days > 0 ? `${count} left` : `passed ${count} ago`;
}

/* ---------- money ---------- */

export const aed = (amount: number) => `AED ${new Intl.NumberFormat('en-AE').format(amount)}`;

/** The penalty for missing either date, in one sentence. */
export const PENALTY_SENTENCE =
  `Not appointing a provider, or not going live, by your date is penalised: ${aed(PENALTY.first)} at first, ` +
  `then ${aed(PENALTY.monthly)} for each month or part of a month it continues, ` +
  `up to ${aed(PENALTY.cap)} in any twelve months.`;

/* ---------- the check ---------- */

export type Answers = {
  /** A company or other organisation, or an individual trading in their own name. */
  who: 'company' | 'individual' | null;
  /** Individuals: registered for VAT, or required to be. */
  vat: 'yes' | 'no' | null;
  sells: 'business' | 'consumer' | null;
  /** Consumer-only sellers: do they buy anything from other businesses? */
  buys: 'yes' | 'no' | null;
  revenue: RevenueBand | null;
};

export type Question = keyof Answers;

export const NO_ANSWERS: Answers = { who: null, vat: null, sells: null, buys: null, revenue: null };

/** The questions still worth asking, in order, given the answers so far. Three
 *  are for everyone. An answer can add one, or settle the matter and remove
 *  those after it: an individual outside VAT is done. */
export function questionsFor(a: Answers): Question[] {
  const asked: Question[] = ['who'];
  if (a.who === 'individual') asked.push('vat');
  if (a.who === 'individual' && a.vat === 'no') return asked;
  asked.push('sells');
  if (a.sells === 'consumer') asked.push('buys');
  if (a.sells === 'consumer' && a.buys === 'no') return asked;
  return [...asked, 'revenue'];
}

export type Result = {
  status: 'incomplete' | 'outside' | 'in';
  headline: string;
  /** Why, in plain words. */
  reasons: string[];
  /** In scope only: which dates apply. */
  band: RevenueBand | null;
};

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];

export function assess(a: Answers): Result {
  // An answer counts only while its question is being asked: going back and
  // changing "individual" to "company" must not leave the VAT answer behind.
  const asked = questionsFor(a);
  const says = <Q extends Question>(question: Q, value: Answers[Q]) => asked.includes(question) && a[question] === value;

  const left = asked.filter((question) => a[question] === null).length;
  if (left) {
    const headline =
      left === asked.length ? 'Answer the questions, and your dates appear here.' : `${COUNT[left]} ${left === 1 ? 'question' : 'questions'} to go.`;
    return { status: 'incomplete', headline, reasons: [], band: null };
  }
  if (says('vat', 'no')) {
    return {
      status: 'outside',
      headline: 'You appear to be out of scope for now.',
      reasons: [
        'Business carried on by an individual who is not a taxable person for VAT is excluded, under a change made in December 2026.',
        'It stops applying if you register for VAT or have to, so check again if your sales approach AED 375,000 in twelve months.',
      ],
      band: null,
    };
  }
  if (says('buys', 'no')) {
    return {
      status: 'outside',
      headline: 'You appear to be out of scope for now.',
      reasons: [
        'Sales to consumers are not part of the system until the Minister of Finance decides otherwise, and you buy nothing from other businesses.',
        'Almost every business buys something from another: rent, stock, software, accounting. One such purchase brings you in, so check this answer twice.',
      ],
      band: null,
    };
  }

  const reasons: string[] = [];
  if (a.sells === 'consumer') {
    reasons.push(
      'Your sales to consumers stay outside for now. Buying from other businesses is what brings you in: the Federal Tax Authority says that still means appointing a provider.'
    );
  } else {
    reasons.push('Invoices to other businesses and to government must be e-invoices from your date. A PDF by email will not count.');
  }
  reasons.push(
    a.who === 'company'
      ? 'It makes no difference whether the company is registered for VAT.'
      : 'As an individual, you are in because you are registered for VAT, or have to be.'
  );
  return { status: 'in', headline: 'You are in scope, and these are your dates.', reasons, band: a.revenue };
}

/* ---------- readiness ---------- */

/** What has to be in place before the go-live date, in the order to do it.
 *  Drawn from the ten-step checklist article. `done` is the tick box, `next`
 *  follows "Next:", and `missing` lists it in a message to us. */
export const READINESS: { key: string; done: string; next: string; missing: string }[] = [
  {
    key: 'provider',
    done: 'We have signed with an accredited provider',
    next: 'shortlist accredited providers that work with your accounting system.',
    missing: 'an accredited provider',
  },
  {
    key: 'records',
    done: 'Our customer and supplier records are correct, including tax registration numbers',
    next: 'check the tax registration numbers in your customer and supplier lists.',
    missing: 'correct customer and supplier records',
  },
  {
    key: 'fields',
    done: 'Our system holds every invoice field the rules require',
    next: 'compare one real invoice with the Ministry of Finance’s list of required fields.',
    missing: 'every required invoice field',
  },
  {
    key: 'purchases',
    done: 'We know how suppliers’ e-invoices will reach our books',
    next: 'decide who receives suppliers’ e-invoices, and how they are approved.',
    missing: 'a route for suppliers’ e-invoices',
  },
  {
    key: 'corrections',
    done: 'Our team corrects invoices by credit note, not by sending a new PDF',
    next: 'agree how corrections are made before the PDFs stop.',
    missing: 'corrections by credit note',
  },
  {
    key: 'tested',
    done: 'We have tested real invoices with our provider',
    next: 'run real invoices through your provider, including a credit note.',
    missing: 'a test with real invoices',
  },
];
