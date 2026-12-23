/**
 * The e-invoicing dates as calendar files, one for each size of business. A
 * phone or desktop calendar opens them and sets the reminders.
 *
 * Only dates still ahead when this was written are included: the larger
 * businesses' provider date was 30 October 2026.
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { SITE } from '../../../consts';
import { PHASES, PENALTY_SENTENCE, type RevenueBand } from '../../../lib/einvoicing';
import { CALENDAR_FILES } from '../../../lib/calendar-files';
import { calendar, type CalendarEvent } from '../../../lib/ics';

/** When the facts were written down, not when the site was built, so the same
 *  facts always give the same file. */
const STAMP = '2026-12-23';
const page = `${SITE.url}/tools/e-invoicing-check/`;

const provider = (band: RevenueBand): CalendarEvent => ({
  uid: `e-invoicing-provider-${band}@numaratech.me`,
  date: PHASES[band].provider,
  title: 'UAE e-invoicing: last day to appoint a provider',
  notes: `${PHASES[band].who}: an accredited service provider has to be appointed by today. ${PENALTY_SENTENCE}\n\nFrom ${SITE.name}: ${page}`,
  url: page,
});
const live = (band: RevenueBand): CalendarEvent => ({
  uid: `e-invoicing-live-${band}@numaratech.me`,
  date: PHASES[band].live,
  title: 'UAE e-invoicing: go live',
  notes: `${PHASES[band].who}: from today, invoices to businesses and government are issued as e-invoices through your provider. A PDF by email no longer counts.\n\nFrom ${SITE.name}: ${page}`,
  url: page,
});

const EVENTS: Record<RevenueBand, CalendarEvent[]> = {
  under50: [provider('under50'), live('under50')],
  over50: [live('over50')],
};

export const getStaticPaths = (() =>
  Object.entries(CALENDAR_FILES).map(([band, dates]) => ({ params: { dates }, props: { band } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(calendar(EVENTS[props.band as RevenueBand], { stamp: STAMP, reminders: [60, 30, 7] }), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
