import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppCard, CurrencyText, StatusBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HomeSummary } from '@/types/domain';

export type SummaryCardProps = {
  summary: HomeSummary;
};

/**
 * Shows what has actually been collected (confirmed only). Pending money is
 * reported separately and is never added into the confirmed total. There is
 * deliberately no "balance": the platform does not hold anyone's money.
 */
export function SummaryCard({ summary }: SummaryCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <AppCard style={styles.card}>
      <ThemedText type="small" themeColor="textSecondary">
        {t('home.collectedToday')}
      </ThemedText>

      <CurrencyText
        type="amount"
        amountMinor={summary.confirmedMinor}
        currency={summary.currency}
      />

      <ThemedText type="small" themeColor="successText">
        {t('home.paymentsConfirmed', { value: summary.confirmedCount })}
      </ThemedText>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.pendingRow}>
        <StatusBadge status="pending" size="sm" />
        <View style={styles.pendingText}>
          <CurrencyText
            type="smallBold"
            amountMinor={summary.pendingMinor}
            currency={summary.currency}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t('home.pendingLabel')} · {t('home.pendingCount', { value: summary.pendingCount })}
          </ThemedText>
        </View>
      </View>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.one,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.two,
  },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  pendingText: {
    flex: 1,
  },
});
