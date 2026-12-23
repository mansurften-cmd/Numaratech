/** What a visitor's WhatsApp message says about their e-invoicing position.
 *  Written from their side, because they are the one sending it. */
import { PHASES, longDate, type Answers, type Result, type RevenueBand } from './einvoicing';

export const bandMessage = (band: RevenueBand) =>
  band === 'under50'
    ? `Our revenue is below AED 50 million, so we have to appoint an e-invoicing provider by ${longDate(PHASES.under50.provider)} and go live by ${longDate(PHASES.under50.live)}. Please help us plan it.`
    : `Our revenue is AED 50 million or more, so e-invoicing applies to us from ${longDate(PHASES.over50.live)}. Please help us get ready.`;

/** For a finished e-invoicing check. */
export function resultMessage(answers: Answers, result: Result): string {
  if (result.status === 'in' && result.band) return bandMessage(result.band);
  const why =
    answers.who === 'individual' && answers.vat === 'no'
      ? 'I trade as an individual, and I am not registered for VAT or required to be'
      : 'We sell only to consumers and buy nothing from other businesses';
  return `Your e-invoicing check says we may be outside it for now. ${why}. Please confirm.`;
}
