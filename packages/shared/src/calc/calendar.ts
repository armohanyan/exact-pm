/** Date helpers working with ISO dates (YYYY-MM-DD) in UTC to avoid timezone drift. */

export const ARMENIAN_HOLIDAYS_MMDD = ['01-01', '01-02', '01-06', '01-28', '03-08', '04-24', '05-01', '05-09', '05-28', '07-05', '09-21', '12-31'];

export const parseISO = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`);
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => {
  const x = parseISO(d);
  x.setUTCDate(x.getUTCDate() + n);
  return toISO(x);
};
export const diffDays = (a: string, b: string) => Math.round((parseISO(a).getTime() - parseISO(b).getTime()) / 86400000);
export const monthKey = (d: string) => d.slice(0, 7);
export const todayISO = () => toISO(new Date());

export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4));
  const em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export const monthEnd = (mk: string) => {
  const [y, m] = mk.split('-').map(Number);
  return toISO(new Date(Date.UTC(y, m, 0)));
};

export interface WorkCalendar {
  workdays: number[]; // 0 = Sunday … 6 = Saturday
  holidays: string[]; // MM-DD (recurring) or YYYY-MM-DD
}

export const DEFAULT_CALENDAR: WorkCalendar = { workdays: [1, 2, 3, 4, 5, 6], holidays: ARMENIAN_HOLIDAYS_MMDD };

export function isWorkday(d: string, cal: WorkCalendar = DEFAULT_CALENDAR) {
  const day = parseISO(d).getUTCDay();
  if (!cal.workdays.includes(day)) return false;
  return !cal.holidays.includes(d.slice(5, 10)) && !cal.holidays.includes(d);
}

/** Working days between start and finish inclusive. */
export function workdaysBetween(start: string, finish: string, cal: WorkCalendar = DEFAULT_CALENDAR) {
  if (finish < start) return 0;
  let n = 0;
  for (let d = start; d <= finish; d = addDays(d, 1)) if (isWorkday(d, cal)) n++;
  return n;
}

/** Fraction (0..1) of a [start, finish] bar that is planned to be done at the end of `date` (calendar-day linear). */
export function plannedFraction(start: string | null, finish: string | null, date: string): number {
  if (!start || !finish) return 0;
  if (date < start) return 0;
  if (date >= finish) return 1;
  const total = diffDays(finish, start) + 1;
  return Math.min(1, Math.max(0, (diffDays(date, start) + 1) / total));
}

/** Share of a bar falling in a given month (calendar-day linear) — used for cash flow and resource demand. */
export function monthShare(start: string, finish: string, mk: string): number {
  const ms = `${mk}-01`;
  const me = monthEnd(mk);
  const s = start > ms ? start : ms;
  const e = finish < me ? finish : me;
  if (e < s) return 0;
  return (diffDays(e, s) + 1) / (diffDays(finish, start) + 1);
}
