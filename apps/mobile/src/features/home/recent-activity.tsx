import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppCard, EmptyState, SectionHeader } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { TransactionRow } from '@/features/activity/transaction-row';
import type { Transaction } from '@/types/domain';

export type RecentActivityProps = {
  transactions: Transaction[];
  onSeeAll: () => void;
  onOpenTransaction: (id: string) => void;
};

export function RecentActivity({
  transactions,
  onSeeAll,
  onOpenTransaction,
}: RecentActivityProps) {
  const { t } = useTranslation();

  return (
    <View style={{ gap: Spacing.three }}>
      <SectionHeader
        title={t('home.recentActivity')}
        actionLabel={transactions.length > 0 ? t('common.seeAll') : undefined}
        onAction={onSeeAll}
      />

      {transactions.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="receipt-outline"
            title={t('home.noActivityTitle')}
            description={t('home.noActivityBody')}
          />
        </AppCard>
      ) : (
        <AppCard padded={false}>
          {transactions.map((transaction, index) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              showDivider={index < transactions.length - 1}
              onPress={() => onOpenTransaction(transaction.id)}
            />
          ))}
        </AppCard>
      )}
    </View>
  );
}
