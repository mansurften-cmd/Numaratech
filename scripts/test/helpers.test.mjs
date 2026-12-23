/** The small pure helpers behind the forms and the date check. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whatsappLink, readWhatsappLink } from '../../src/lib/whatsapp.ts';
import { nextWorkingDays } from '../../src/lib/working-days.ts';
import { calendar } from '../../src/lib/ics.ts';

test('a WhatsApp message survives the trip through a link', () => {
  const message = 'Hello NUMARATECH, 50% & more?\nLine two + “quotes” #1';
  const link = whatsappLink('https://wa.me/971529742697', message);
  assert.doesNotMatch(link, /[+"\s]/);
  assert.deepEqual(readWhatsappLink(link), { base: 'https://wa.me/971529742697', message });
  assert.deepEqual(readWhatsappLink('https://wa.me/971529742697'), { base: 'https://wa.me/971529742697', message: '' });
});

test('call days skip weekends and New Year, and start tomorrow', () => {
  assert.deepEqual(
    nextWorkingDays('2026-12-29', 5).map((day) => `${day.weekday} ${day.date}`),
    ['Wed 30 Dec', 'Thu 31 Dec', 'Mon 4 Jan', 'Tue 5 Jan', 'Wed 6 Jan']
  );
  assert.deepEqual(nextWorkingDays('2027-11-30', 2).map((day) => day.iso), ['2027-12-01', '2027-12-06']);
});

test('a calendar file is one a phone will accept', () => {
  const file = calendar(
    [{ uid: 'a@numaratech.me', date: '2027-12-31', title: 'E-invoicing: appoint a provider, today', notes: `Long ${'word '.repeat(40)}`, url: 'https://numaratech.me/' }],
    { stamp: '2026-12-23', reminders: [30, 7] }
  );
  const lines = file.split('\r\n');
  assert.equal(lines.at(-1), '');
  assert.ok(lines.every((line) => new TextEncoder().encode(line).length <= 75 && !line.includes('\n')));
  assert.match(file, /DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101/);
  assert.match(file, /SUMMARY:E-invoicing: appoint a provider\\, today/);
  assert.equal(file.match(/TRIGGER:-P(30|7)D/g).length, 2);
  // Unfolded, the note is whole again.
  assert.match(file.replaceAll('\r\n ', ''), /DESCRIPTION:Long (word ){40}/);
});
