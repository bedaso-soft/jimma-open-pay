export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;

export type PasswordProblem =
  | 'too_short'
  | 'too_long'
  | 'needs_letter'
  | 'needs_digit';

/**
 * At least 8 characters with a letter and a number. The same rule runs on the
 * phone (for quick feedback) and on the server (the one that counts).
 */
export function checkPassword(password: string): PasswordProblem | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return 'too_short';
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return 'too_long';
  }
  if (!/[A-Za-z]/.test(password)) {
    return 'needs_letter';
  }
  if (!/\d/.test(password)) {
    return 'needs_digit';
  }
  return null;
}
