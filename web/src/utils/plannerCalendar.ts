import { HolidayUtil, Solar } from 'lunar-javascript';
import { PlanItem } from './plannerModel';

export interface CalendarDayInfo {
  dateKey: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  weekday: number; // 1=Mon..7=Sun
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  subLabel: string;
  subKind: 'festival' | 'term' | 'month' | 'normal';
  lunarDayText: string;
  lunarMonthText: string;
  lunarFull: string;
  ganZhi: string;
  zodiac: string;
  constellation: string;
  solarTerm: string;
  festivals: string[];
  holidayBadge: 'rest' | 'work' | null;
  holidayName: string;
  yi: string[];
  ji: string[];
  weekOfYear: number;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateKey(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function todayDateKey(): string {
  const now = new Date();
  return formatDateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function parseYMD(raw?: string): { y: number; m: number; d: number; key: string; weekday: number } | null {
  if (!raw) return null;
  const m = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(raw);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  const wd = dt.getDay() === 0 ? 7 : dt.getDay();
  return { y, m: mo, d, key: formatDateKey(y, mo, d), weekday: wd };
}

function getISOWeekNumber(y: number, m: number, d: number): number {
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

function shortFestivalName(name: string): string {
  const s = (name || '').trim();
  if (s.length <= 4) return s;
  return s.replace(/节$/, '').slice(0, 4);
}

export function getCalendarDayInfo(y: number, m: number, d: number, currentMonth: number, todayKey = todayDateKey()): CalendarDayInfo {
  const solar = Solar.fromYmd(y, m, d);
  const lunar = solar.getLunar();
  const dateKey = formatDateKey(y, m, d);
  const jsDay = solar.getWeek(); // 0=Sun..6=Sat
  const weekday = jsDay === 0 ? 7 : jsDay;
  const isWeekend = weekday === 6 || weekday === 7;

  const holiday = HolidayUtil.getHoliday(y, m, d);
  const holidayBadge: 'rest' | 'work' | null = holiday ? (holiday.isWork() ? 'work' : 'rest') : null;
  const holidayName = holiday ? holiday.getName() : '';

  const solarTerm = lunar.getJieQi() || '';
  const festSet = new Set<string>();
  for (const f of lunar.getFestivals() || []) if (f) festSet.add(f);
  for (const f of solar.getFestivals() || []) if (f) festSet.add(f);
  const festivals = Array.from(festSet);

  const lunarDayText = lunar.getDayInChinese();
  const lunarMonthText = `${lunar.getMonthInChinese()}月`;

  let subLabel = lunarDayText;
  let subKind: CalendarDayInfo['subKind'] = 'normal';
  if (festivals.length > 0) {
    subLabel = shortFestivalName(festivals[0]);
    subKind = 'festival';
  } else if (solarTerm) {
    subLabel = solarTerm;
    subKind = 'term';
  } else if (holidayName && holiday && holiday.getTarget() === dateKey) {
    subLabel = shortFestivalName(holidayName);
    subKind = 'festival';
  } else if (lunarDayText === '初一') {
    subLabel = lunarMonthText;
    subKind = 'month';
  }

  let yi: string[] = [];
  let ji: string[] = [];
  try {
    yi = (lunar.getDayYi() || []).filter((x: string) => x && x !== '无').slice(0, 6);
    ji = (lunar.getDayJi() || []).filter((x: string) => x && x !== '无').slice(0, 6);
  } catch {}

  const lunarFull = `${lunar.getYearInGanZhi()}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
  const ganZhi = `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInGanZhi()}月 ${lunar.getDayInGanZhi()}日`;

  return {
    dateKey,
    year: y,
    month: m,
    day: d,
    weekday,
    inCurrentMonth: m === currentMonth,
    isToday: dateKey === todayKey,
    isWeekend,
    subLabel,
    subKind,
    lunarDayText,
    lunarMonthText,
    lunarFull,
    ganZhi,
    zodiac: lunar.getYearShengXiao() || '',
    constellation: `${solar.getXingZuo()}座`,
    solarTerm,
    festivals,
    holidayBadge,
    holidayName,
    yi,
    ji,
    weekOfYear: getISOWeekNumber(y, m, d),
  };
}

/**
 * Generates a Monday-first 42-day (6 x 7) calendar matrix for the given year & 1-based month.
 */
export function buildMonthCalendarGrid(year: number, month1: number): CalendarDayInfo[] {
  const todayKey = todayDateKey();
  const first = new Date(year, month1 - 1, 1);
  const firstWeekdayMon = first.getDay() === 0 ? 7 : first.getDay(); // 1=Mon..7=Sun
  const offset = firstWeekdayMon - 1;
  const cells: CalendarDayInfo[] = [];

  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(year, month1 - 1, 1 - offset + i);
    cells.push(getCalendarDayInfo(dt.getFullYear(), dt.getMonth() + 1, dt.getDate(), month1, todayKey));
  }
  return cells;
}

export function getMonthLunarSpanLabel(cells: CalendarDayInfo[]): string {
  const inMonth = cells.filter((c) => c.inCurrentMonth);
  if (!inMonth.length) return '';
  const first = inMonth[0];
  const last = inMonth[inMonth.length - 1];
  const head = `${first.zodiac}年 · ${first.lunarMonthText}`;
  return first.lunarMonthText === last.lunarMonthText ? head : `${head} ~ ${last.lunarMonthText}`;
}

/**
 * Maps plan items onto a target calendar date, honoring exact dates, multi-day spans,
 * and recurring rules (respecting China statutory HolidayUtil workdays for "weekdays").
 */
export function matchPlanItemsForDate(items: PlanItem[], cell: CalendarDayInfo): PlanItem[] {
  const hits: PlanItem[] = [];
  for (const it of items) {
    const start = parseYMD(it.time);
    const end = parseYMD(it.end_time);
    const rep = (it.repeat || 'once').toLowerCase();

    if (rep === 'daily' || rep === 'hourly') {
      if (!start || cell.dateKey >= start.key) hits.push(it);
      continue;
    }
    if (rep === 'weekdays') {
      const isWorkday = cell.holidayBadge === 'work' || (cell.holidayBadge !== 'rest' && !cell.isWeekend);
      if (isWorkday && (!start || cell.dateKey >= start.key)) hits.push(it);
      continue;
    }
    if (rep === 'weekly') {
      if (start && cell.dateKey >= start.key && cell.weekday === start.weekday) {
        hits.push(it);
      }
      continue;
    }
    if (rep === 'monthly') {
      if (start && cell.dateKey >= start.key && cell.day === start.d) {
        hits.push(it);
      }
      continue;
    }
    if (start && end) {
      if (cell.dateKey >= start.key && cell.dateKey <= end.key) hits.push(it);
    } else if (start) {
      if (cell.dateKey === start.key) hits.push(it);
    } else if (end) {
      if (cell.dateKey === end.key) hits.push(it);
    }
  }
  return hits;
}

export function extractTimeOnlyPart(raw?: string): string {
  if (!raw) return '';
  const m = /(\d{1,2}:\d{2})/.exec(raw);
  return m ? m[1] : '';
}
