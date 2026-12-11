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

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 90_000 -> "01:30", 3_900_000 -> "1h 05m", 200_000_000 -> "2d 7h". */
export function formatRemaining(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${pad2(minutes)}m`;
  }
  return `${pad2(minutes)}:${pad2(seconds)}`;
}

/** "7 Dec 2026 · 14:05" in the device's language and clock style. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const time = date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day} · ${time}`;
}

/** "7 Dec 2026" in the device's language. */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
