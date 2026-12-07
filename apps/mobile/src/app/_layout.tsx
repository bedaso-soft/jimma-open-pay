import '@/i18n';

import { Stack } from 'expo-router';

import { useTheme } from '@/hooks/use-theme';

/**
 * Root navigator. The four tabs live inside the "(tabs)" group; every other
 * screen (providers now, Pay / Receive / auth later) opens on top of them
 * with a back button. Group names are not part of the URL, so "/payments"
 * and "/activity" keep working.
 */
export default function RootLayout() {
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
