import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PaymentStatus } from '@/types/domain';

export type { PaymentStatus };

/**
 * Payment statuses plus "cancelled" (payment requests) and "late" / "due"
 * (Iqub members).
 */
export type BadgeStatus = PaymentStatus | 'cancelled' | 'late' | 'due';

type IconName = ComponentProps<typeof Ionicons>['name'];

type StatusStyle = {
  icon: IconName;
  /** Used for the tinted background and the icon. */
  tone: ThemeColor;
  /** Darker variant used for the text so contrast stays readable. */
  textTone: ThemeColor;
};

// Color is never the only signal: every status also has its own icon and label.
const STATUS_STYLES: Record<BadgeStatus, StatusStyle> = {
  confirmed: { icon: 'checkmark-circle', tone: 'success', textTone: 'successText' },
  pending: { icon: 'time-outline', tone: 'warning', textTone: 'warningText' },
  failed: { icon: 'close-circle', tone: 'danger', textTone: 'dangerText' },
  expired: { icon: 'hourglass-outline', tone: 'muted', textTone: 'textSecondary' },
  reversed: { icon: 'arrow-undo-outline', tone: 'danger', textTone: 'dangerText' },
  cancelled: { icon: 'ban-outline', tone: 'muted', textTone: 'textSecondary' },
  late: { icon: 'alarm-outline', tone: 'danger', textTone: 'dangerText' },
  due: { icon: 'ellipse-outline', tone: 'muted', textTone: 'textSecondary' },
};

export type StatusBadgeProps = {
  status: BadgeStatus;
  /** Overrides the translated label. */
  label?: string;
  size?: 'sm' | 'md';
};

export function StatusBadge({ status, label, size = 'md' }: StatusBadgeProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const config = STATUS_STYLES[status];
  const text = label ?? t(`status.${status}`);
  const isSmall = size === 'sm';

  return (
    <View
      accessible
      accessibilityLabel={text}
      style={[
        styles.badge,
        isSmall ? styles.small : styles.medium,
        // Hex color + "26" alpha gives a soft tint of the status color.
        { backgroundColor: `${theme[config.tone]}26` },
      ]}
    >
      <Ionicons
        name={config.icon}
        size={isSmall ? 14 : 16}
        color={theme[config.tone]}
      />
      <ThemedText
        type={isSmall ? 'small' : 'smallBold'}
        themeColor={config.textTone}
        style={isSmall ? styles.smallText : undefined}
      >
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    gap: Spacing.one,
  },
  medium: {
    paddingHorizontal: Spacing.two + Spacing.one,
    paddingVertical: Spacing.one + Spacing.half,
  },
  small: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half + 1,
  },
  smallText: {
    fontWeight: '600',
    lineHeight: 16,
  },
});
