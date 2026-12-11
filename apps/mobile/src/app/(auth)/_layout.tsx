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
