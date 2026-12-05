/**
 * UAE VAT at the standard rate, as a pure function: add VAT to a net amount,
 * or take it out of a gross one. Worked in whole fils, so net + VAT always
 * equals the total exactly, rounded half up to the nearest fils.
 *
 * Standard-rated supplies only. Zero-rated and exempt supplies carry no VAT,
 * and the calculator page says so. No DOM here: the page script and the
 * verification harness both import it.
 */

export const VAT_RATE = 0.05;

export type VatMode = 'add' | 'extract';

export type VatResult = { net: number; vat: number; gross: number };

export function computeVat(amount: number | null, mode: VatMode): VatResult | null {
  if (amount === null || !Number.isFinite(amount) || amount < 0) return null;
  const fils = Math.round(amount * 100);
  if (mode === 'add') {
    const vat = Math.round(fils * VAT_RATE);
    return { net: fils / 100, vat: vat / 100, gross: (fils + vat) / 100 };
  }
  // VAT inside a gross amount is 5/105 of it, i.e. one twenty-first.
  const vat = Math.round((fils * VAT_RATE) / (1 + VAT_RATE));
  return { net: (fils - vat) / 100, vat: vat / 100, gross: fils / 100 };
}
