import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  CurrencyText,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  StatusBadge,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDateTime } from '@/lib/time';

import { HistoryTimeline } from './history-timeline';
import { useTransaction } from './use-transaction';

export default function TransactionDetailScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, reload } = useTransaction(id);

  const header = (
    <AppHeader
      title={t('activity.detailTitle')}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t('activity.loadError')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { transaction, history, providerReference, hasReceipt, attemptId } =
    state.detail;
  const isReceived = transaction.direction === 'received';
  const isConfirmed = transaction.status === 'confirmed';

  // A message that matches what is actually known about the payment.
  let noteKey: string | null = null;
  let noteTone: ThemeColor = 'warning';
  if (transaction.status === 'pending') {
    noteKey = isReceived ? 'activity.note.pendingReceived' : 'activity.note.pendingPaid';
  } else if (transaction.status === 'failed') {
    noteKey = 'activity.note.failed';
    noteTone = 'danger';
  } else if (transaction.status === 'expired') {
    noteKey = 'activity.note.expired';
    noteTone = 'muted';
  } else if (transaction.status === 'reversed') {
    noteKey = 'activity.note.reversed';
    noteTone = 'danger';
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.hero}>
        <View style={styles.badges}>
          <StatusBadge status={transaction.status} />
          {transaction.isTest ? <TestBadge /> : null}
        </View>

        <CurrencyText
          type="amount"
          amountMinor={transaction.amountMinor}
          currency={transaction.currency}
          // Only a confirmed payment gets the "+" and the success color.
          showSign={isReceived && isConfirmed}
          themeColor={isReceived && isConfirmed ? 'successText' : 'text'}
          style={styles.center}
        />

        <ThemedText themeColor="textSecondary" style={styles.center}>
          {isReceived ? t('receipt.receivedFrom') : t('receipt.paidTo')}{' '}
          <ThemedText type="smallBold">{transaction.counterpartyName}</ThemedText>
        </ThemedText>
      </AppCard>

      {noteKey ? (
        <AppCard style={{ borderColor: theme[noteTone] }}>
          <ThemedText type="small">{t(noteKey)}</ThemedText>
        </AppCard>
      ) : null}

      <AppCard style={styles.details}>
        <Row label={t('activity.reference')} value={transaction.reference} selectable />
        <Row label={t('activity.method')} value={transaction.providerName} />
        {providerReference ? (
          <Row
            label={t('activity.providerReference')}
            value={providerReference}
            selectable
          />
        ) : null}
        <Row label={t('activity.started')} value={formatDateTime(transaction.createdAt)} />
        {transaction.confirmedAt ? (
          <Row
            label={t('activity.confirmedAt')}
            value={formatDateTime(transaction.confirmedAt)}
          />
        ) : null}
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('activity.history')} />
        <AppCard>
          <HistoryTimeline entries={history} />
        </AppCard>
      </View>

      <View style={styles.actions}>
        {hasReceipt ? (
          <AppButton
            title={t('receipt.view')}
            icon="receipt-outline"
            size="lg"
            onPress={() =>
              router.push({ pathname: '/receipt/[id]', params: { id: transaction.id } })
            }
          />
        ) : (
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {t('activity.noReceiptYet')}
          </ThemedText>
        )}

        {transaction.status === 'pending' && !isReceived && attemptId ? (
          <AppButton
            title={t('activity.checkStatus')}
            variant="secondary"
            onPress={() =>
              router.push({ pathname: '/pay/status/[id]', params: { id: attemptId } })
            }
          />
        ) : null}
      </View>
    </ScreenContainer>
  );
}

function Row({
  label,
  value,
  selectable,
}: {
  label: string;
  value: string;
  selectable?: boolean;
}) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.rowValue} selectable={selectable}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: Spacing.three,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  center: {
    textAlign: 'center',
  },
  details: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  rowValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
  section: {
    gap: Spacing.three,
  },
  actions: {
    gap: Spacing.two,
  },
});
