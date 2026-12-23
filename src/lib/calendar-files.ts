/** Where each calendar file lives. The files themselves are built by
 *  src/pages/tools/e-invoicing-check/[dates].ics.ts. */
import type { RevenueBand } from './einvoicing';

export const CALENDAR_FILES: Record<RevenueBand, string> = {
  under50: 'below-aed-50-million',
  over50: 'aed-50-million-or-more',
};

export const calendarHref = (band: RevenueBand) => `/tools/e-invoicing-check/${CALENDAR_FILES[band]}.ics`;
