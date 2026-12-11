import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import {
  DEFAULT_PREFERENCES,
  sanitizePreferences,
  type NotificationPreferences,
  type Preferences,
  type ThemePreference,
} from '@/lib/preferences-schema';

const STORAGE_KEY = 'jop.preferences';

let current: Preferences = DEFAULT_PREFERENCES;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function applyTheme(theme: ThemePreference): void {
  // null hands control back to the phone's own light or dark setting.
  // The web preview of React Native has no setColorScheme, so it is skipped
  // there instead of crashing; the page then follows the browser's setting.
  try {
    if (typeof Appearance.setColorScheme === 'function') {
      Appearance.setColorScheme(theme === 'system' ? null : theme);
    }
  } catch {
    // The saved choice is still kept; only applying it live failed.
  }
}

/** Reads saved preferences once at startup and applies the saved theme. */
export async function loadPreferences(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      current = sanitizePreferences(JSON.parse(raw));
    }
  } catch {
    // Corrupt or unreadable storage falls back to the defaults.
  }
  applyTheme(current.theme);
  emit();
}

export async function updatePreferences(patch: {
  theme?: ThemePreference;
  notifications?: Partial<NotificationPreferences>;
}): Promise<void> {
  current = {
    theme: patch.theme ?? current.theme,
    notifications: { ...current.notifications, ...patch.notifications },
  };
  applyTheme(current.theme);
  emit();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // The change still applies for this session even if saving failed.
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
