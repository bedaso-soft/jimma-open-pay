export type ThemePreference = 'system' | 'light' | 'dark';

export type NotificationPreferences = {
  paymentConfirmed: boolean;
  needsAttention: boolean;
  dailySummary: boolean;
};

export type Preferences = {
  theme: ThemePreference;
  notifications: NotificationPreferences;
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'system',
  notifications: {
    paymentConfirmed: true,
    needsAttention: true,
    dailySummary: false,
  },
};

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Turns whatever was stored on the phone into valid preferences.
 * Anything missing, misspelled or of the wrong type falls back to the default.
 */
export function sanitizePreferences(raw: unknown): Preferences {
  const input = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const notifications =
    typeof input.notifications === 'object' && input.notifications !== null
      ? (input.notifications as Record<string, unknown>)
      : {};
  const defaults = DEFAULT_PREFERENCES;

  const theme =
    input.theme === 'light' || input.theme === 'dark' || input.theme === 'system'
      ? input.theme
      : defaults.theme;

  return {
    theme,
    notifications: {
      paymentConfirmed: asBoolean(
        notifications.paymentConfirmed,
        defaults.notifications.paymentConfirmed,
      ),
      needsAttention: asBoolean(
        notifications.needsAttention,
        defaults.notifications.needsAttention,
      ),
      dailySummary: asBoolean(
        notifications.dailySummary,
        defaults.notifications.dailySummary,
      ),
    },
  };
}
