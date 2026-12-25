/**
 * When UAE Corporate Tax and VAT returns fall due. Used by the filing dates
 * tool and tested in scripts/test/filing-dates.test.mjs. No DOM, no imports.
 *
 * The rules, checked on FILING_CHECKED_ON:
 *
 *   1. Corporate Tax: the return and the payment are due within nine months
 *      of the end of the tax period (Federal Decree-Law 47 of 2022). A year
 *      that ends on the last day of a month is due on the last day of the
 *      ninth month after it: 31 December gives 30 September.
 *   2. VAT: the return is due "no later than the 28th day following the end of
 *      the relevant tax period or by such other date as determined by the
 *      Authority" (Cabinet Resolution 52 of 2017), and so is the payment.
 *   3. No official text was found that moves a Corporate Tax date falling on a
 *      weekend, so nothing here promises extra days: a weekend date is flagged
 *      with the Friday before it.
 */

export const FILING_CHECKED_ON = '25 December 2026';

/** How VAT is filed. The quarters are named by the first month one ends in. */
export type VatPeriods = 'none' | 'monthly' | 'q1' | 'q2' | 'q3';

export const VAT_PERIODS: Record<VatPeriods, { label: string; ends: number[] }> = {
  q1: { label: 'Quarters ending Jan, Apr, Jul, Oct', ends: [1, 4, 7, 10] },
  q2: { label: 'Quarters ending Feb, May, Aug, Nov', ends: [2, 5, 8, 11] },
  q3: { label: 'Quarters ending Mar, Jun, Sep, Dec', ends: [3, 6, 9, 12] },
  monthly: { label: 'Every month', ends: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  none: { label: 'Not registered for VAT', ends: [] },
};

export type Filing = {
  tax: 'Corporate Tax' | 'VAT';
  /** ISO dates: the end of the period, and the last day to file and pay. */
  periodEnd: string;
  due: string;
  /** The Friday before, when the due date is a Saturday or Sunday. */
  friday: string | null;
};

const iso = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);

/** The last day of a month. Months outside 1 to 12 run into the next year. */
export const monthEnd = (year: number, month: number) => iso(year, month + 1, 0);

export const corporateTaxDue = (year: number, month: number) => monthEnd(year, month + 9);
export const vatDue = (year: number, month: number) => iso(year, month + 1, 28);

export function fridayBefore(date: string): string | null {
  const day = new Date(`${date}T00:00:00Z`);
  const past = { 6: 1, 0: 2 }[day.getUTCDay()];
  if (!past) return null;
  day.setUTCDate(day.getUTCDate() - past);
  return day.toISOString().slice(0, 10);
}

/** Every return due from today to the same day next year, soonest first. */
export function filings(yearEndMonth: number, vat: VatPeriods | null, today: string): Filing[] {
  const year = Number(today.slice(0, 4));
  // From 29 February, a year on is 28 February.
  const until = `${year + 1}${today.slice(4).replace('-02-29', '-02-28')}`;
  const found: Filing[] = [];
  const add = (tax: Filing['tax'], periodEnd: string, due: string) => {
    if (due >= today && due < until) found.push({ tax, periodEnd, due, friday: fridayBefore(due) });
  };
  for (let y = year - 1; y <= year + 1; y += 1) {
    add('Corporate Tax', monthEnd(y, yearEndMonth), corporateTaxDue(y, yearEndMonth));
    for (const month of vat ? VAT_PERIODS[vat].ends : []) add('VAT', monthEnd(y, month), vatDue(y, month));
  }
  return found.sort((a, b) => a.due.localeCompare(b.due) || a.tax.localeCompare(b.tax));
}
