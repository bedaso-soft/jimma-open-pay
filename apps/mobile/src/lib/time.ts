import type { TFunction } from 'i18next';

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** "Just now", "12 min ago", "3 h ago", "Yesterday", or a short date. */
export function formatRelativeTime(
  iso: string,
  t: TFunction,
  now: Date = new Date(),
): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);

  if (minutes < 1) {
    return t('time.justNow');
  }
  if (minutes < 60) {
    return t('time.minutesAgo', { value: minutes });
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24 && isSameDay(then, now)) {
    return t('time.hoursAgo', { value: hours });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(then, yesterday)) {
    return t('time.yesterday');
  }

  return then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
