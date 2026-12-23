/** The e-invoicing rules: src/lib/einvoicing.ts. The dates and amounts are
 *  written out here a second time on purpose, so a slip in the module fails
 *  the build instead of reaching a business that relies on it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assess,
  questionsFor,
  timeLeft,
  dubaiToday,
  daysBetween,
  longDate,
  aed,
  NO_ANSWERS,
  PHASES,
  PENALTY,
  PENALTY_SENTENCE,
  SOURCES,
  READINESS,
} from '../../src/lib/einvoicing.ts';

const answer = (given) => ({ ...NO_ANSWERS, ...given });

test('the statutory dates are the ones in the decisions', () => {
  const shown = Object.fromEntries(
    Object.entries(PHASES).map(([key, { provider, live }]) => [key, [longDate(provider), longDate(live)]])
  );
  assert.deepEqual(shown, {
    over50: ['30 October 2026', '1 January 2027'],
    under50: ['31 March 2027', '1 July 2027'],
    government: ['31 March 2027', '1 October 2027'],
  });
});

test('the penalties are the ones in Cabinet Decision 173 of 2026', () => {
  assert.deepEqual({ ...PENALTY }, {
    first: 5000, monthly: 5000, cap: 50000, invoice: 100, invoiceCap: 5000, data: 250, dataCap: 5000,
  });
  assert.match(PENALTY_SENTENCE, /AED 5,000 at first, then AED 5,000 for each month or part of a month it continues, up to AED 50,000 in any twelve months\.$/);
});

test('a company that sells to businesses is in, on the dates for its revenue', () => {
  for (const revenue of ['under50', 'over50']) {
    const result = assess(answer({ who: 'company', sells: 'business', revenue }));
    assert.equal(result.status, 'in');
    assert.equal(result.band, revenue);
  }
});

test('selling only to consumers does not take a business out if it buys from others', () => {
  const buys = assess(answer({ who: 'company', sells: 'consumer', buys: 'yes', revenue: 'under50' }));
  assert.equal(buys.status, 'in');
  assert.match(buys.reasons[0], /still means appointing a provider/);
  const buysNothing = assess(answer({ who: 'company', sells: 'consumer', buys: 'no' }));
  assert.equal(buysNothing.status, 'outside');
});

test('an individual is out only when not a taxable person for VAT', () => {
  assert.equal(assess(answer({ who: 'individual', vat: 'no' })).status, 'outside');
  assert.equal(assess(answer({ who: 'individual', vat: 'yes', sells: 'business', revenue: 'under50' })).status, 'in');
  // A company's VAT position never matters, whatever was ticked before.
  assert.equal(assess(answer({ who: 'company', vat: 'no', sells: 'business', revenue: 'under50' })).status, 'in');
});

test('only the questions that matter are asked', () => {
  assert.deepEqual(questionsFor(NO_ANSWERS), ['who', 'sells', 'revenue']);
  assert.deepEqual(questionsFor(answer({ who: 'company', vat: 'no' })), ['who', 'sells', 'revenue']);
  assert.deepEqual(questionsFor(answer({ who: 'individual' })), ['who', 'vat', 'sells', 'revenue']);
  assert.deepEqual(questionsFor(answer({ who: 'individual', vat: 'no' })), ['who', 'vat']);
  assert.deepEqual(questionsFor(answer({ who: 'company', sells: 'consumer' })), ['who', 'sells', 'buys', 'revenue']);
  assert.deepEqual(questionsFor(answer({ who: 'company', sells: 'consumer', buys: 'no' })), ['who', 'sells', 'buys']);
  assert.deepEqual(questionsFor(answer({ who: 'individual', vat: 'yes', sells: 'consumer', buys: 'yes' })), [
    'who', 'vat', 'sells', 'buys', 'revenue',
  ]);
});

test('an unfinished check says how much is left', () => {
  assert.equal(assess(NO_ANSWERS).headline, 'Answer the questions, and your dates appear here.');
  assert.equal(assess(answer({ who: 'individual' })).headline, 'Three questions to go.');
  assert.equal(assess(answer({ who: 'company' })).headline, 'Two questions to go.');
  assert.equal(assess(answer({ who: 'company', sells: 'business' })).headline, 'One question to go.');
});

test('every combination of answers gives a result, never a guess', () => {
  const options = { who: ['company', 'individual', null], vat: ['yes', 'no', null], sells: ['business', 'consumer', null], buys: ['yes', 'no', null], revenue: ['under50', 'over50', null] };
  let combinations = [{}];
  for (const [key, values] of Object.entries(options)) {
    combinations = combinations.flatMap((sofar) => values.map((value) => ({ ...sofar, [key]: value })));
  }
  assert.equal(combinations.length, 243);
  for (const given of combinations) {
    const result = assess(given);
    const unanswered = questionsFor(given).some((question) => given[question] === null);
    assert.equal(result.status === 'incomplete', unanswered, JSON.stringify(given));
    assert.equal(result.band !== null, result.status === 'in', JSON.stringify(given));
  }
});

test('days are counted in Dubai, not where the visitor is', () => {
  // 21:00 UTC on 30 March is already 1am on the 31st in Dubai.
  assert.equal(dubaiToday(new Date('2027-03-30T21:00:00Z')), '2027-03-31');
  assert.equal(dubaiToday(new Date('2027-03-30T19:59:00Z')), '2027-03-30');
  assert.equal(daysBetween('2026-12-23', '2027-03-31'), 98);
});

test('time left reads correctly before, on and after the day', () => {
  assert.equal(timeLeft('2027-03-31', '2026-12-23'), '98 days left');
  assert.equal(timeLeft('2027-03-31', '2027-03-30'), '1 day left');
  assert.equal(timeLeft('2027-03-31', '2027-03-31'), 'today');
  assert.equal(timeLeft('2027-03-31', '2027-04-01'), 'passed 1 day ago');
  assert.equal(timeLeft('2026-10-30', '2026-12-23'), 'passed 54 days ago');
});

test('every source is an official UAE government page', () => {
  for (const { label, href } of Object.values(SOURCES)) {
    assert.match(new URL(href).hostname, /^(mof|tax)\.gov\.ae$/, label);
  }
});

test('the readiness list reads as six separate steps', () => {
  assert.equal(new Set(READINESS.map((item) => item.key)).size, 6);
  for (const { next } of READINESS) assert.match(next, /^[a-z].*\.$/);
  assert.equal(aed(50000), 'AED 50,000');
});
