/**
 * Normalizes an Ethiopian mobile number to +251XXXXXXXXX, or returns null.
 * Accepts 09…, 07…, 9…, 2519…, +2519… and ignores spaces and dashes.
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '');
  let national: string | null = null;

  if (/^\+251[79]\d{8}$/.test(digits)) {
    national = digits.slice(4);
  } else if (/^251[79]\d{8}$/.test(digits)) {
    national = digits.slice(3);
  } else if (/^0[79]\d{8}$/.test(digits)) {
    national = digits.slice(1);
  } else if (/^[79]\d{8}$/.test(digits)) {
    national = digits;
  }

  return national ? `+251${national}` : null;
}

/** "+251912345678" -> "+251 91 234 5678" */
export function formatPhone(normalized: string): string {
  const national = normalized.replace(/^\+251/, '');
  if (national.length !== 9) {
    return normalized;
  }
  return `+251 ${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5)}`;
}
