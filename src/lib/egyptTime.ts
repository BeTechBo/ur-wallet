/**
 * Returns the current date string (YYYY-MM-DD) and 24-hour clock hour (0-23)
 * in Egypt's official timezone (Africa/Cairo), automatically accounting for DST.
 */
export function getCairoDateAndHour(date: Date = new Date()): { dateStr: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find(p => p.type === type)?.value || '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hour = parseInt(get('hour'), 10);
  if (hour === 24) hour = 0;

  return { dateStr: `${year}-${month}-${day}`, hour };
}

/**
 * Returns the earliest `active_date` (YYYY-MM-DD) considered currently active.
 * Puzzles are published at 8:00 PM (20:00) Egypt time, so before 20:00 yesterday's
 * puzzle remains active; from 20:00 onward only today's puzzle is active.
 */
export function getCairoChallengeCutoffDate(publishHour: number = 20): string {
  const { dateStr, hour } = getCairoDateAndHour();
  if (hour >= publishHour) {
    return dateStr;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const yesterdayUtc = new Date(Date.UTC(y, m - 1, d - 1));
  return yesterdayUtc.toISOString().split('T')[0];
}
