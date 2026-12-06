import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppCardProps = {
  children: ReactNode;
  /** When provided, the whole card becomes tappable. */
  onPress?: () => void;
  /** Set false for cards that manage their own inner spacing (lists). */
  padded?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function AppCard({
  children,
  onPress,
  padded = true,
  accessibilityLabel,
  style,
}: AppCardProps) {
  const theme = useTheme();

  const surface: StyleProp<ViewStyle> = [
    styles.card,
    {
      backgroundColor: theme.backgroundElement,
      borderColor: theme.border,
    },
    padded && styles.padded,
    style,
  ];

  if (!onPress) {
    return <View style={surface}>{children}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [surface, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  padded: {
    padding: Spacing.three,
  },
  pressed: {
    opacity: 0.9,
  },
});
