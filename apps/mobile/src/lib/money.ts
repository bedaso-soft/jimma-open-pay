/**
 * Money is always an integer in minor units (ETB santim: 100 per birr).
 * Floating-point numbers are never used to hold or add money.
 */

export type CurrencyCode = 'ETB';

export type Money = {
  amountMinor: number;
  currency: CurrencyCode;
};

const MINOR_PER_MAJOR = 100;

export function assertMinorUnits(amountMinor: number): void {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new Error(
      `Amount must be a safe integer in minor units, got ${amountMinor}`,
    );
  }
}

/** 125000 -> "1,250.00" */
export function formatAmount(amountMinor: number): string {
  assertMinorUnits(amountMinor);

  const negative = amountMinor < 0;
  const abs = Math.abs(amountMinor);
  const minor = abs % MINOR_PER_MAJOR;
  const major = (abs - minor) / MINOR_PER_MAJOR;

  const majorText = String(major).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const minorText = String(minor).padStart(2, '0');

  return `${negative ? '-' : ''}${majorText}.${minorText}`;
}

/** 125000 -> "ETB 1,250.00" */
export function formatMoney(
  amountMinor: number,
  currency: CurrencyCode = 'ETB',
): string {
  return `${currency} ${formatAmount(amountMinor)}`;
}

/**
 * Cleans text typed into an amount field: digits and one dot,
 * at most two decimals, no leading zeros ("007" -> "7", ".5" -> "0.5").
 */
export function sanitizeAmountInput(text: string): string {
  let cleaned = text.replace(/[^\d.]/g, '');

  const firstDot = cleaned.indexOf('.');
  if (firstDot !== -1) {
    cleaned =
      cleaned.slice(0, firstDot + 1) +
      cleaned.slice(firstDot + 1).replace(/\./g, '');
    const [whole = '', fraction = ''] = cleaned.split('.');
    cleaned = `${whole === '' ? '0' : whole}.${fraction.slice(0, 2)}`;
  }

  return cleaned.replace(/^0+(?=\d)/, '');
}

/**
 * "250.5" -> 25050. Returns null for anything that is not a valid amount.
 * Uses string math only, so there are no floating-point rounding errors.
 */
export function parseAmountToMinor(input: string): number | null {
  const trimmed = input.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }

  const [whole = '0', fraction = ''] = trimmed.split('.');
  const minor = Number(whole) * MINOR_PER_MAJOR + Number(fraction.padEnd(2, '0'));

  return Number.isSafeInteger(minor) ? minor : null;
}
