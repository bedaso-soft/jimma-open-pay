#!/usr/bin/env bash
# Fix for the web preview: theme crash, hydration mismatch, deprecated setting.
# Run from ~/jimma-open-pay/apps/mobile :   bash apply-fix-web.sh
# The files it changes are copied to .jop-backup-fix-web/ first.
set -euo pipefail

if [ ! -f package.json ] || [ ! -f app.json ] || [ ! -f "src/app/(auth)/_layout.tsx" ]; then
  echo "Run this from apps/mobile, after the Auth step (apply-a2-auth.sh) has been applied." >&2
  exit 1
fi

if [ -d ".jop-backup-fix-web" ]; then
  echo "Backup folder .jop-backup-fix-web already exists. Remove or rename it, then run again." >&2
  exit 1
fi

mkdir -p ".jop-backup-fix-web/src/preferences" ".jop-backup-fix-web/src/app/(auth)"
cp app.json .jop-backup-fix-web/app.json
cp src/preferences/preferences.ts .jop-backup-fix-web/src/preferences/preferences.ts
cp "src/app/(auth)/_layout.tsx" ".jop-backup-fix-web/src/app/(auth)/_layout.tsx"

write_file() {
  mkdir -p "$(dirname "$1")"
}

write_file "src/preferences/preferences.ts"
cat > "src/preferences/preferences.ts" <<'__JOP_EOF__'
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
__JOP_EOF__

write_file "src/app/(auth)/_layout.tsx"
cat > "src/app/(auth)/_layout.tsx" <<'__JOP_EOF__'
import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

// Always start on the welcome screen, whatever the file order is.
export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  const theme = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    />
  );
}
__JOP_EOF__


# The web preview no longer pre-renders on a server (a login-based app gains
# nothing from it, and it caused the "hydration failed" message).
node -e "
const fs = require('fs');
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
j.expo.web = { ...(j.expo.web || {}), output: 'single' };
fs.writeFileSync('app.json', JSON.stringify(j, null, 2) + '\n');
console.log('app.json: web.output is now', j.expo.web.output);
"

echo
echo "Done. Backups are in .jop-backup-fix-web/"
echo "Restart the app so the new setting is picked up:"
echo "  npx expo start --clear --tunnel ngrok"
