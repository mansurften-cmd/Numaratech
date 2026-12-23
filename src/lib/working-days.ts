/** The next working days in the UAE, for the call form's quick choices. */

/** Public holidays that fall on the same date every year (New Year, National
 *  Day). The others follow the moon and are announced late, and we confirm
 *  every time by hand anyway. */
const FIXED_HOLIDAYS = new Set(['01-01', '12-02', '12-03']);

/** The first `count` working days after `today` (YYYY-MM-DD), Monday to
 *  Friday. Today itself is left out: we promise an answer within one
 *  business day, not within the hour. */
export function nextWorkingDays(today: string, count: number): { iso: string; weekday: string; date: string }[] {
  const days = [];
  const day = new Date(`${today}T00:00:00Z`);
  while (days.length < count) {
    day.setUTCDate(day.getUTCDate() + 1);
    const iso = day.toISOString().slice(0, 10);
    const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
    if (weekend || FIXED_HOLIDAYS.has(iso.slice(5))) continue;
    const part = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(day);
    days.push({ iso, weekday: part({ weekday: 'short' }), date: part({ day: 'numeric', month: 'short' }) });
  }
  return days;
}
