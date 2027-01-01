export const CHINA_TIMEZONE = 'Asia/Shanghai';

function toValidDate(input?: string | number | Date): Date | null {
  if (input === undefined || input === null || input === '') return new Date();
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function formatChinaDateTime(
  input?: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  const d = toValidDate(input);
  if (!d) return typeof input === 'string' ? input : '';
  return d.toLocaleString(locale ?? 'zh-CN', {
    hour12: false,
    ...options,
    timeZone: CHINA_TIMEZONE,
  });
}

export function formatChinaDate(
  input?: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  const d = toValidDate(input);
  if (!d) return typeof input === 'string' ? input : '';
  return d.toLocaleDateString(locale ?? 'zh-CN', {
    ...options,
    timeZone: CHINA_TIMEZONE,
  });
}

export function formatChinaTime(
  input?: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
  locale?: string,
): string {
  const d = toValidDate(input);
  if (!d) return typeof input === 'string' ? input : '';
  return d.toLocaleTimeString(locale ?? 'zh-CN', {
    hour12: false,
    ...options,
    timeZone: CHINA_TIMEZONE,
  });
}

export function getChinaNowParts(input?: string | number | Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const d = toValidDate(input) || new Date();
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: CHINA_TIMEZONE,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const map: Record<string, string> = {};
  for (const part of fmt.formatToParts(d)) {
    map[part.type] = part.value;
  }
  const hour = Number(map.hour);
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: hour === 24 ? 0 : hour,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function getChinaDateISO(input?: string | number | Date): string {
  const p = getChinaNowParts(input);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}
