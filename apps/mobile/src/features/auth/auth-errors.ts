import type { TFunction } from 'i18next';

import { checkPassword } from '@/lib/password';
import { ServiceError } from '@/services/errors';

/** Turns a server error into a message the person can act on. */
export function authErrorMessage(t: TFunction, error: unknown): string {
  const code = error instanceof Error ? error.message : 'failed';
  const seconds = error instanceof ServiceError ? (error.retryAfterSeconds ?? 0) : 0;
  return t(`auth.errors.${code}`, {
    seconds,
    defaultValue: t('auth.errors.failed'),
  });
}

/** The specific password problem, for instant feedback before asking the server. */
export function passwordProblemMessage(t: TFunction, password: string): string | undefined {
  const problem = checkPassword(password);
  return problem ? t(`auth.passwordProblem.${problem}`) : undefined;
}
