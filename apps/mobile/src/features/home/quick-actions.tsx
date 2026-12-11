import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type QuickActionKey = 'pay' | 'receive' | 'request' | 'collections';

const ACTIONS: { key: QuickActionKey; icon: IconName }[] = [
  { key: 'pay', icon: 'scan-outline' },
  { key: 'receive', icon: 'qr-code-outline' },
  { key: 'request', icon: 'document-text-outline' },
  { key: 'collections', icon: 'people-outline' },
];

export type QuickActionsProps = {
  onPress: (key: QuickActionKey) => void;
  /** Actions the person's role cannot use are left out. */
  hidden?: QuickActionKey[];
};

export function QuickActions({ onPress, hidden = [] }: QuickActionsProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View style={styles.row}>
      {ACTIONS.filter(({ key }) => !hidden.includes(key)).map(({ key, icon }) => (
        <Pressable
          key={key}
          onPress={() => onPress(key)}
          accessibilityRole="button"
          accessibilityLabel={t(`home.${key}`)}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <View style={[styles.circle, { backgroundColor: theme.primaryLight }]}>
            <Ionicons name={icon} size={26} color={theme.primary} />
          </View>
          <ThemedText type="smallBold" style={styles.label} numberOfLines={2}>
            {t(`home.${key}`)}
          </ThemedText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
  },
  circle: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
});
