import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  CurrencyText,
  ListRow,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import { formatRelativeTime } from '@/lib/time';
import type { Transaction } from '@/types/domain';

export type TransactionRowProps = {
  transaction: Transaction;
  showDivider?: boolean;
  onPress?: () => void;
};

export function TransactionRow({
  transaction,
  showDivider = false,
  onPress,
}: TransactionRowProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  const isReceived = transaction.direction === 'received';
  const isConfirmed = transaction.status === 'confirmed';
  const when = formatRelativeTime(transaction.createdAt, t);

  return (
    <ListRow
      showDivider={showDivider}
      onPress={onPress}
      accessibilityLabel={`${transaction.counterpartyName}, ${formatMoney(
        transaction.amountMinor,
        transaction.currency,
      )}, ${t(`status.${transaction.status}`)}`}
      leading={
        <View style={[styles.icon, { backgroundColor: theme.primaryLight }]}>
          <Ionicons
            name={isReceived ? 'arrow-down-outline' : 'arrow-up-outline'}
            size={20}
            color={theme.primary}
          />
        </View>
      }
      title={
        <View style={styles.titleRow}>
          <ThemedText style={styles.title} numberOfLines={1}>
            {transaction.counterpartyName}
          </ThemedText>
          {transaction.isTest ? <TestBadge /> : null}
        </View>
      }
      subtitle={`${transaction.providerName} · ${when}`}
      trailing={
        <>
          <CurrencyText
            type="smallBold"
            amountMinor={transaction.amountMinor}
            currency={transaction.currency}
            // Only a confirmed payment gets the "+" and the success color.
            showSign={isReceived && isConfirmed}
            themeColor={isConfirmed && isReceived ? 'successText' : 'text'}
          />
          <StatusBadge status={transaction.status} size="sm" />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  icon: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
});
