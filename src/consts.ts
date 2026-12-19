// NUMARATECH — single source of truth for site metadata and navigation.
// Note the spelling: NUMARATECH, all caps, one word, with an A.

import { SITE_ORIGIN } from '../site.config.mjs';

/**
 * Small counts read as words in running copy — "three groups", "Four we
 * intend to build" — the way an editor would set them, and the way the
 * hero strip already did by hand. Above ten, digits. `sentence` capitalises
 * for a heading that opens with the number.
 */
export function spell(n: number, sentence = false): string {
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const w = words[n] ?? String(n);
  return sentence ? w.charAt(0).toUpperCase() + w.slice(1) : w;
}

export const SITE = {
  name: 'NUMARATECH',
  /**
   * Full registered name, used in the footer and on the legal pages. The trading
   * name everywhere else is simply NUMARATECH.
   */
  legalName: 'NUMARATECH FOR ACCOUNTING AND TAX CONSULTANTS',
  tagline: 'Finance and compliance for UAE business — advisory and platform.',
  /** The home page's <title>. Kept under 60 characters so search results
   *  show it whole; the tagline is for the footer, not the tab. */
  titleTag: 'Accounting and Tax Consultants in Dubai, UAE',
  /** Meta and Open Graph description, under 160 characters so it is not
   *  truncated in search results. The long form lives in the About copy. */
  description:
    'UAE accounting and tax consultancy, and the platform behind it: Corporate Tax computation and IFRS statements from one mapped ledger. Dubai.',
  /**
   * The origin that actually serves: https://numaratech.me since 8 December
   * 2026. Canonical, og:url, the sitemap and the structured data all read it.
   *
   * Defined once in site.config.mjs, because astro.config.mjs and the
   * generated robots.txt need the same value and cannot import this file.
   * See LAUNCH.md for the full migration sequence.
   */
  url: SITE_ORIGIN,
  /**
   * Trade licence, as recorded in the owner's goAML registration and brand
   * guide (Notion, checked 13 October 2026). An e-Trader licence issued by
   * Dubai's Department of Economy and Tourism. Shown in the footer, the
   * terms, the advisory strip and the structured data — the claim "licensed
   * practice" is now checkable rather than asserted.
   */
  licence: {
    number: '1632409',
    type: 'e-Trader',
    authority: 'Department of Economy and Tourism, Dubai',
    authorityShort: 'Dubai DET',
  },
  /**
   * Association, at the owner's request (25 October 2026). Wording rests on
   * the network's own correspondence: the name is written with spaces
   * ("G R A M P"), with no logo, as its founder member firm asked on 18
   * October 2026; and the UAE presence is listed on gramp.in under Gautam
   * Joshi & Co. LLP, "not as UAE member" (24 October 2026). So the site says
   * "associated with" and states plainly that NUMARATECH is a separate
   * business and not a member firm. Do not strengthen this to "member",
   * "partner" or "part of" without the network's written agreement — Indian
   * CA networks are governed by ICAI's networking guidelines.
   */
  association: {
    // Non-breaking spaces between the letters, so the name never splits
    // across two lines ("G" / "R A M P") on a narrow screen.
    name: 'G\u00a0R\u00a0A\u00a0M\u00a0P Network',
    url: 'https://gramp.in/',
    host: 'gramp.in',
    // gramp.in states "ICAI Registered Network NRN_W_00062" on its home page.
    description: 'an ICAI-registered network of Chartered Accountant firms with offices across India',
    /**
     * The network's logo in the footer's association row. OFF (null) until
     * BOTH are true:
     *   1. written permission from the network's IP custodian to display it
     *      (the logo is the network's registered intellectual property, and
     *      NUMARATECH is associated with the network, not a member firm);
     *   2. the network's official artwork, unaltered, is in public/associations/
     *      — preferably an SVG, and preferably the reversed (white) version,
     *      since the footer is dark navy.
     * Then set, e.g.:
     *   logo: { src: '/associations/gramp.svg', width: 120, height: 32, plate: false }
     * `plate: true` puts a full-colour logo on a white tile instead of
     * recolouring it (altering another firm's mark is not acceptable).
     * Until then the row shows the name set in type, "G R A M P", which is the
     * no-logo treatment the network's founder firm asked for. If `logo` is
     * set and the file is missing, the build fails and nothing is deployed.
     */
    logo: null as null | { src: string; width: number; height: number; plate?: boolean },
  },
  /** Official profiles (LinkedIn company page, Google Business Profile URL).
   *  Emitted as schema.org sameAs once filled in — it is how search engines
   *  join the site to the business's other listings. Empty until they exist. */
  sameAs: [] as readonly string[],
  locale: 'en_AE',
  /** The owner's domain address, from 14 December 2026 at his instruction
   *  (hello@numaratech.me before that). Cloudflare Email Routing forwards it
   *  to his existing mailbox; it receives only, so replies go out from that
   *  mailbox until a sending mailbox is set up. Every page, the privacy
   *  notice, the terms, security.txt and the structured data read this value. */
  email: 'mansur@numaratech.me',
  /** Single source of truth. Nothing may hard-code a number. Non-breaking
   *  spaces, so the number never wraps across two lines. */
  phoneDisplay: '+971\u00a052\u00a0974\u00a02697',
  /** E.164, no spaces or dashes, so it dials correctly from mobile. */
  phoneHref: '+971529742697',
  /** WhatsApp click-to-chat on the same number (owner's choice, 25 October
   *  2026). A plain link: no WhatsApp widget or script is loaded, so the CSP
   *  and the no-third-party-scripts rule are untouched. The privacy notice
   *  names WhatsApp as a channel. */
  whatsappHref: 'https://wa.me/971529742697',
  /** City and country only, by the owner's instruction (17 October 2026):
   *  the practice publishes no street address. */
  address: {
    city: 'Dubai',
    country: 'United Arab Emirates',
  },
} as const;

/**
 * The full, gated UAE Corporate Tax calculator, which lives outside this site.
 *
 * Point `url` at whichever deployment is current — the Base44 build or the
 * Cloudflare one. Every link to the full calculator on this site reads this
 * value, so switching hosts is a one-line change.
 *
 * Set `url` to an empty string to hide every link to it site-wide; the free
 * on-site estimator continues to work either way.
 */
export const CALCULATOR = {
  /** Hidden from 8 to 19 December 2026 while the Base44 build said Small
   *  Business Relief ended on 31 December 2026. Corrected there on
   *  19 December 2026 to 31 December 2029 (Ministerial Decision No. 131 of
   *  2026), with its projection moved to 2030, and the link restored. */
  url: 'https://numaratech.base44.app',
  /** Shown as the link text. */
  label: 'Open the full Corporate Tax calculator',
  /** One line explaining what the full tool adds over the on-site estimator. */
  note:
    'Handles free zone qualifying income, groups, loss relief and instalments, and saves your workings.',
  /** True if the external tool asks for contact details before showing results. */
  gated: true,
} as const;

/** Whether a link to the external calculator should be rendered at all. */
export const hasCalculator = () => CALCULATOR.url.trim() !== '';

/**
 * Booking a call.
 *
 * `url` is a booking page the owner creates — for example a Google Calendar
 * appointment schedule (calendar.google.com → Create → Appointment
 * schedule → share the booking page link). Paste the link below and redeploy:
 * every "Book a call" button on the site then opens it, and the privacy
 * notice names it.
 *
 * When switching it on, also update the privacy notice's "Last updated"
 * date (src/pages/privacy.astro): the notice gains a Booking line.
 *
 * Blank, the buttons go to the booking block on /contact/, which offers a
 * WhatsApp message with the request already written, or an email. Either
 * way it is a plain link: no booking widget or script is embedded.
 */
export const BOOKING = {
  url: '',
  /** Who runs the booking page, for the privacy notice. */
  provider: 'Google Calendar',
  label: 'Book a 30-minute call',
} as const;

export const hasBooking = () => BOOKING.url.trim() !== '';

/** Where every "Book a call" button goes. */
export const bookingHref = () => (hasBooking() ? BOOKING.url : '/contact/#book');

/** WhatsApp with the booking request already typed. */
export const whatsappBookingHref = () =>
  `${SITE.whatsappHref}?text=${encodeURIComponent(
    `Hello, I would like to book a 30-minute call with ${SITE.name}. A good time for me is: `
  )}`;

/** Email with the subject already set. */
export const emailBookingHref = () =>
  `mailto:${SITE.email}?subject=${encodeURIComponent('Booking a 30-minute call')}`;

/**
 * Contact form delivery, via Web3Forms (https://web3forms.com).
 *
 * The form posts straight from the visitor's browser to Web3Forms, which
 * forwards the message to your mailbox. There is no server-side code and no
 * server secret — which is why this site deploys as pure static assets.
 *
 * `accessKey` is a PUBLIC key. Web3Forms is designed for it to sit in
 * client-side markup, so committing it here is expected and not a leak. It is
 * not a credential for anything other than delivering to your own address.
 *
 * To activate the form: enter your email at https://web3forms.com, paste the
 * access key they send you below, and redeploy. While it is blank the contact
 * page hides the form and shows the direct email details instead — a visible
 * gap rather than a form that silently discards enquiries.
 */
export const WEB3FORMS = {
  accessKey: '',
  endpoint: 'https://api.web3forms.com/submit',
  /** Subject line on the email that reaches you. */
  subject: 'Website enquiry — NUMARATECH',
} as const;

/** True once an access key is present, so the form can be rendered. */
export const hasContactForm = () => WEB3FORMS.accessKey.trim() !== '';

export type NavItem = {
  label: string;
  href: string;
  children?: { label: string; href: string; note?: string }[];
};

// Two offerings, kept deliberately separate: the licensed advisory practice and
// the software platform. Advisory comes first — it is the regulated business.
//
// The advisory children mirror the practice's own three groups. Each group page
// carries its services as anchored sections, so the menu stays at three entries
// rather than listing every service line.
export const NAV: NavItem[] = [
  {
    label: 'Advisory',
    href: '/advisory/',
    children: [
      {
        label: 'Accounting & Audit Support',
        href: '/advisory/accounting-audit/',
        note: 'IFRS, outsourced CFO, audit support',
      },
      {
        label: 'Tax & Advisory',
        href: '/advisory/tax/',
        note: 'Corporate Tax, VAT & Transfer Pricing',
      },
      {
        label: 'Risk & Compliance',
        href: '/advisory/risk-compliance/',
        note: 'AML, UBO, goAML',
      },
      {
        label: 'Fixed fees',
        href: '/fees/',
        note: 'What each service costs, before we start',
      },
      {
        label: 'Case studies',
        href: '/case-studies/',
        note: 'Anonymised engagements',
      },
      {
        label: 'For accounting firms',
        href: '/partners/',
        note: 'UAE compliance for your clients, white-label',
      },
    ],
  },
  {
    label: 'Platform',
    href: '/platform/',
    children: [
      {
        label: 'Corporate Tax Engine',
        href: '/platform/corporate-tax/',
        note: 'Compute, reconcile and file UAE Corporate Tax',
      },
      {
        label: 'FS Studio',
        href: '/platform/fs-studio/',
        note: 'IFRS financial statements from your ledger',
      },
      {
        label: 'Free tools',
        href: '/tools/',
        note: 'VAT calculator, relief check, Corporate Tax estimator',
      },
      {
        label: 'Roadmap',
        href: '/platform/#roadmap',
        note: 'What we intend to build next',
      },
      {
        label: 'Implementation and support',
        href: '/services/',
        note: 'Getting the platform running on your ledger',
      },
    ],
  },
  { label: 'Business case', href: '/business-case/' },
  { label: 'Insights', href: '/insights/' },
  { label: 'About', href: '/about/' },
];

export const FOOTER_NAV = [
  {
    heading: 'Advisory',
    links: [
      { label: 'Overview', href: '/advisory/' },
      { label: 'Accounting & Audit Support', href: '/advisory/accounting-audit/' },
      { label: 'Tax & Advisory', href: '/advisory/tax/' },
      { label: 'Risk & Compliance', href: '/advisory/risk-compliance/' },
      { label: 'Fixed fees', href: '/fees/' },
      { label: 'Case studies', href: '/case-studies/' },
    ],
  },
  {
    heading: 'Platform',
    links: [
      { label: 'Overview', href: '/platform/' },
      { label: 'Corporate Tax Engine', href: '/platform/corporate-tax/' },
      { label: 'FS Studio', href: '/platform/fs-studio/' },
      { label: 'Free tools', href: '/tools/' },
      { label: 'Roadmap', href: '/platform/#roadmap' },
      { label: 'Implementation and support', href: '/services/' },
    ],
  },
  {
    heading: 'Company',
    links: [
      { label: 'About', href: '/about/' },
      { label: 'Business case', href: '/business-case/' },
      { label: 'Insights', href: '/insights/' },
      { label: 'Partner with us', href: '/partners/' },
      { label: 'Changing accountants', href: '/changing-accountants/' },
      { label: 'Contact', href: '/contact/' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy notice', href: '/privacy/' },
      { label: 'Terms of use', href: '/terms/' },
      { label: 'Security', href: '/security/' },
    ],
  },
] as const;

/**
 * Publicly documented UAE Corporate Tax parameters used by the on-site
 * estimator. These are statutory figures, not NUMARATECH opinion — they are
 * kept here so a single edit updates every page that cites them.
 *
 * Review against the current Federal Tax Authority guidance before each
 * release; tax law changes and this file is the place it must be reflected.
 */
export const UAE_CT = {
  /** Headline rate applied to taxable income above the threshold. */
  standardRate: 0.09,
  /** Taxable income up to and including this amount is taxed at 0%. */
  zeroBandCeiling: 375_000,
  /** Revenue ceiling for electing Small Business Relief. Must be met in the
   *  tax period AND every earlier tax period since 1 June 2023. */
  smallBusinessReliefRevenueCap: 3_000_000,
  /** Last tax-period end date for which the relief may be elected. Was 31
   *  December 2026 under Ministerial Decision No. 73 of 2023; extended by
   *  Ministerial Decision No. 131 of 2026 (signed 29 July 2026, announced by
   *  the Ministry of Finance on 7 August 2026). Checked 13 October 2026. */
  smallBusinessReliefLastPeriodEnd: '31 December 2029',
  currency: 'AED',
  /** Regime applies to financial years beginning on or after this date. */
  effectiveFrom: '1 June 2023',
} as const;
