/** When UAE returns fall due: src/lib/filing-dates.ts. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { corporateTaxDue, vatDue, fridayBefore, filings } from '../../src/lib/filing-dates.ts';

test('Corporate Tax is due at the end of the ninth month after the year end', () => {
  assert.equal(corporateTaxDue(2026, 12), '2027-09-30');
  assert.equal(corporateTaxDue(2026, 3), '2026-12-31');
  assert.equal(corporateTaxDue(2026, 6), '2027-03-31');
  assert.equal(corporateTaxDue(2026, 1), '2026-10-31');
  // The ninth month is February, in a leap year and out of one.
  assert.equal(corporateTaxDue(2026, 5), '2027-02-28');
  assert.equal(corporateTaxDue(2027, 5), '2028-02-29');
});

test('VAT is due on the 28th of the month after the period', () => {
  assert.equal(vatDue(2027, 3), '2027-04-28');
  assert.equal(vatDue(2026, 12), '2027-01-28');
  assert.equal(vatDue(2027, 1), '2027-02-28');
});

test('a weekend date points to the Friday before, and a weekday to nothing', () => {
  assert.equal(fridayBefore('2027-02-28'), '2027-02-26'); // Sunday
  assert.equal(fridayBefore('2027-08-28'), '2027-08-27'); // Saturday
  assert.equal(fridayBefore('2027-01-28'), null); // Thursday
});

test('the list covers twelve months from today, in order', () => {
  const list = filings(12, 'q3', '2026-12-25').map((f) => `${f.tax} ${f.periodEnd} ${f.due}`);
  assert.deepEqual(list, [
    'VAT 2026-12-31 2027-01-28',
    'VAT 2027-03-31 2027-04-28',
    'VAT 2027-06-30 2027-07-28',
    'Corporate Tax 2026-12-31 2027-09-30',
    'VAT 2027-09-30 2027-10-28',
  ]);
  for (let month = 1; month <= 12; month += 1) {
    for (const today of ['2026-12-25', '2027-01-01', '2027-02-28', '2028-02-29', '2027-09-30']) {
      const all = filings(month, 'monthly', today);
      assert.equal(all.filter((f) => f.tax === 'Corporate Tax').length, 1, `${month} ${today}`);
      // A year from 29 February stops short of the 28th, so it holds eleven.
      assert.equal(all.filter((f) => f.tax === 'VAT').length, today.endsWith('-02-29') ? 11 : 12, `${month} ${today}`);
      assert.ok(all.every((f) => f.due >= today));
    }
    assert.equal(filings(month, 'none', '2027-01-01').length, 1);
    assert.equal(filings(month, null, '2027-01-01').length, 1);
  }
  // A return due today is still on the list.
  assert.equal(filings(12, 'none', '2027-09-30')[0].due, '2027-09-30');
});
