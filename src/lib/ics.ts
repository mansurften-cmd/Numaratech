/** A calendar file: all-day events with reminders. RFC 5545 asks for CRLF
 *  line ends, escaped punctuation, and lines of at most 75 bytes. */

export type CalendarEvent = { uid: string; date: string; title: string; notes: string; url: string };

const escape = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

/** Folds a long line: each continuation starts with one space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = '';
  for (const char of line) {
    const limit = parts.length ? 74 : 75;
    if (encoder.encode(part + char).length > limit) {
      parts.push(part);
      part = '';
    }
    part += char;
  }
  return [...parts, part].join('\r\n ');
}

const compact = (iso: string) => iso.replaceAll('-', '');
const dayAfter = (iso: string) => new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** `stamp` is when the file was written: the build passes a fixed date, so
 *  the same facts always give the same file. Reminders are in days before. */
export function calendar(events: CalendarEvent[], { stamp, reminders }: { stamp: string; reminders: number[] }): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NUMARATECH//UAE e-invoicing dates//EN', 'CALSCALE:GREGORIAN'];
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${compact(stamp)}T000000Z`,
      `DTSTART;VALUE=DATE:${compact(event.date)}`,
      `DTEND;VALUE=DATE:${compact(dayAfter(event.date))}`,
      `SUMMARY:${escape(event.title)}`,
      `DESCRIPTION:${escape(event.notes)}`,
      `URL:${event.url}`,
      'TRANSP:TRANSPARENT',
      ...reminders.flatMap((days) => [
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escape(event.title)}`,
        `TRIGGER:-P${days}D`,
        'END:VALARM',
      ]),
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
