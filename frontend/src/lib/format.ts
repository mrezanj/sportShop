/**
 * Shared Persian number formatting for all customer and staff-facing amounts.
 * Values remain numeric in the API and calculations; this is display-only.
 */
export type NumericDisplayValue = number | string | null | undefined;

export function formatNumber(value: NumericDisplayValue, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;

  const normalized = String(value)
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[٬،,\s]/g, '');
  const numeric = Number(normalized);

  if (!Number.isFinite(numeric)) return String(value);
  return new Intl.NumberFormat('fa-IR', {
    useGrouping: true,
    maximumFractionDigits: 0,
  }).format(numeric);
}

/** Monetary amounts are stored and calculated as integer Toman values. */
export const formatMoney = formatNumber;
