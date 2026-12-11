import '@/i18n';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { loadPreferences } from '@/preferences/preferences';
import { SessionProvider, useAuth } from '@/session/session-context';

/**
 * Which screens exist depends on where the person is:
 *  - signed out: only the sign-in screens
 *  - signed in, no workspace yet: only onboarding
 *  - signed in with a workspace: the app
 * A screen outside the current group cannot be opened, even by a link.
 */
function RootNavigator() {
  const theme = useTheme();
  const { status } = useAuth();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'needsWorkspace'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={status === 'ready'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="providers" />
        <Stack.Screen name="receive/index" />
        <Stack.Screen name="receive/qr" />
        <Stack.Screen name="receive/new" />
        <Stack.Screen name="receive/[id]" />
        <Stack.Screen name="pay/index" />
        <Stack.Screen name="pay/confirm" />
        <Stack.Screen name="pay/status/[id]" />
        <Stack.Screen name="receipt/[id]" />
        <Stack.Screen name="transaction/[id]" />
        <Stack.Screen name="collections/index" />
        <Stack.Screen name="collections/new" />
        <Stack.Screen name="collections/[id]" />
        <Stack.Screen name="workspaces" />
        <Stack.Screen name="team" />
        <Stack.Screen name="change-password" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();

  // Applies the saved theme (system, light or dark) as soon as the app starts.
  useEffect(() => {
    void loadPreferences();
  }, []);

  return (
    <SessionProvider>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <RootNavigator />
    </SessionProvider>
  );
}
