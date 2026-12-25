/**
 * One Open Graph card per page, rasterised at build time.
 *
 * The headline here is the share headline, which is deliberately not always
 * the <title>: "About" is a fine tab label and a useless thing to see in a
 * timeline. Anything not listed falls back to the site card, so a new page
 * still shares with a branded image rather than a blank one.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { renderOgPng, ogSlug } from '../../og';
import { SERVICE_GROUPS } from '../../services';
import { INSIGHTS } from '../../insights';
import { BRIEFS, BRIEF_SERIES } from '../../briefs';
import { KEY_SERVICES, keyServicePath } from '../../key-services';
import { CASE_STUDIES } from '../../case-studies';

const CARDS: { path: string; title: string; kicker?: string }[] = [
  { path: '/', title: 'Finance that can be defended.', kicker: 'Advisory and platform' },
  { path: '/advisory/', title: 'Judgement, on the record.', kicker: 'Advisory' },
  { path: '/platform/', title: 'It computes and it evidences. It does not decide.', kicker: 'Platform' },
  { path: '/platform/corporate-tax/', title: 'Trial balance to filed return.', kicker: 'Corporate Tax Engine' },
  { path: '/platform/fs-studio/', title: 'IFRS statements, generated.', kicker: 'FS Studio' },
  { path: '/platform/small-business-relief-check/', title: 'Can you elect Small Business Relief?', kicker: 'Free tool' },
  { path: BRIEF_SERIES.path, title: 'What changed in the week, and what falls due.', kicker: BRIEF_SERIES.name },
  { path: '/services/', title: 'Licensing the software is the easy part.', kicker: 'Implementation' },
  { path: '/business-case/', title: 'What the close actually costs.', kicker: 'Business case' },
  { path: '/about/', title: 'A practice that builds its own tools.', kicker: 'About' },
  { path: '/insights/', title: 'What we have written down.', kicker: 'Insights' },
  { path: '/contact/', title: 'Tell us what is due, and when.', kicker: 'Contact' },
  { path: '/contact/sent/', title: 'Sent. We will be in touch.', kicker: 'Contact' },
  { path: '/contact/not-sent/', title: 'That did not send.', kicker: 'Contact' },
  { path: '/privacy/', title: 'What we collect, and why.', kicker: 'Privacy' },
  { path: '/terms/', title: 'The terms you are reading this under.', kicker: 'Legal' },
  // Astro reports the 404 route's pathname as /404, so the slug must match
  // what Base.astro derives — not the .html filename it is emitted under.
  { path: '/404', title: 'That page is not here.', kicker: 'Not found' },
  { path: '/fees/', title: 'The price, before the work.', kicker: 'Fixed fees' },
  { path: '/tools/', title: 'Do the sum before you call.', kicker: 'Free tools' },
  { path: '/tools/vat-calculator/', title: 'Add VAT, or take it out.', kicker: 'UAE VAT calculator' },
  { path: '/tools/filing-dates/', title: 'Know what is due, and when.', kicker: 'Free UAE tax filing dates' },
  { path: '/tools/e-invoicing-check/', title: 'Does e-invoicing apply to you, and when?', kicker: 'Free UAE e-invoicing check' },
  { path: '/partners/', title: 'UAE compliance for your clients, behind your name.', kicker: 'For accounting firms' },
  { path: '/changing-accountants/', title: 'Changing accountants, without missing a deadline.', kicker: 'Changing accountants' },
  { path: '/security/', title: 'How we look after your data.', kicker: 'Security' },
  { path: '/case-studies/', title: 'What the work actually looked like.', kicker: 'Case studies' },
  { path: '/start/', title: 'E-invoicing, VAT and Corporate Tax, handled.', kicker: 'Fixed fees from AED 750' },
  ...KEY_SERVICES.map((page) => ({ path: keyServicePath(page), title: page.title, kicker: 'Fixed-fee service' })),
  ...CASE_STUDIES.map((study) => ({ path: `/case-studies/${study.slug}/`, title: study.title, kicker: 'Case study' })),
  // Advisory groups and insights come from their own sources, so adding either
  // gets a card without anyone remembering to edit this file.
  ...SERVICE_GROUPS.map((group) => ({
    path: `/advisory/${group.slug}/`,
    title: group.strap,
    kicker: group.name,
  })),
  ...INSIGHTS.map((insight) => ({
    path: `/insights/${insight.slug}/`,
    title: insight.title,
    kicker: insight.topic,
  })),
  ...BRIEFS.map((brief) => ({
    path: `${BRIEF_SERIES.path}${brief.slug}/`,
    title: brief.title,
    kicker: BRIEF_SERIES.name,
  })),
];

export const getStaticPaths: GetStaticPaths = () =>
  CARDS.map((card) => ({
    params: { slug: ogSlug(card.path) },
    props: { title: card.title, kicker: card.kicker },
  }));

export const GET: APIRoute = async ({ props }) => {
  const png = await renderOgPng({
    title: props.title as string,
    kicker: props.kicker as string | undefined,
  });
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
};
