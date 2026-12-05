const PERSIAN_DATE_FORMATTER = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC',
});

const normalizeDigits = (value: string) => value
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));

function jalaliParts(date: Date) {
  const parts = Object.fromEntries(PERSIAN_DATE_FORMATTER.formatToParts(date).map(part => [part.type, part.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

function jalaliYearStart(year: number): Date | null {
  const approximate = Date.UTC(year + 621, 2, 19);
  for (let offset = -2; offset <= 3; offset += 1) {
    const candidate = new Date(approximate + offset * 86400000);
    const parts = jalaliParts(candidate);
    if (parts.year === year && parts.month === 1 && parts.day === 1) return candidate;
  }
  return null;
}

export function jalaliDateToIso(value: string): string | null {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(normalizeDigits(value.trim()));
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const start = jalaliYearStart(year);
  const next = jalaliYearStart(year + 1);
  if (!start || !next) return null;
  const yearLength = Math.round((next.getTime() - start.getTime()) / 86400000);
  const monthLength = month <= 6 ? 31 : month <= 11 ? 30 : yearLength - 336;
  if (day > monthLength) return null;
  const daysBeforeMonth = month <= 6 ? (month - 1) * 31 : 186 + (month - 7) * 30;
  const result = new Date(start.getTime() + (daysBeforeMonth + day - 1) * 86400000);
  const parts = jalaliParts(result);
  if (parts.year !== year || parts.month !== month || parts.day !== day) return null;
  return result.toISOString().slice(0, 10);
}

export function isoToJalaliDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC',
  }).format(date).replace(/-/g, '/');
}

export function formatPersianDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric',
  }).format(date);
}

export function formatPersianDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }).format(date);
}

export function toJalaliDateTimeInput(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}/${values.month}/${values.day} ${values.hour}:${values.minute}`;
}

export function jalaliDateTimeToIso(value: string): string | null {
  const match = /^(\d{4}[/-]\d{1,2}[/-]\d{1,2})\s+(\d{1,2}):(\d{2})$/.exec(normalizeDigits(value.trim()));
  if (!match) return null;
  const date = jalaliDateToIso(match[1]);
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  if (!date || hour > 23 || minute > 59) return null;
  const localDate = new Date(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+03:30`);
  if (Number.isNaN(localDate.getTime())) return null;
  return localDate.toISOString();
}
