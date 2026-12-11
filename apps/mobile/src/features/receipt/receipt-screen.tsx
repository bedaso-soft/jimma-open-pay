import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  CurrencyText,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { formatDateTime } from '@/lib/time';
import { services } from '@/services';
import type { Receipt } from '@/types/domain';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unavailable' }
  | { status: 'ready'; receipt: Receipt };

export default function ReceiptScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [state, setState] = useState<State>({ status: 'loading' });
  const mounted = useRef(true);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const receipt = await services.pay.getReceipt(id);
      if (mounted.current) {
        setState({ status: 'ready', receipt });
      }
    } catch (error) {
      if (!mounted.current) {
        return;
      }
      // A receipt exists only for a verified, confirmed payment.
      setState({
        status:
          error instanceof Error && error.message === 'not_confirmed'
            ? 'unavailable'
            : 'error',
      });
    }
  }, [id]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const header = (
    <AppHeader
      title={t('receipt.title')}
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

  if (state.status === 'unavailable') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <EmptyState
          icon="receipt-outline"
          title={t('receipt.onlyConfirmed')}
          actionLabel={t('common.back')}
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t('receipt.loadFailed')}
          retryLabel={t('common.retry')}
          onRetry={load}
        />
      </ScreenContainer>
    );
  }

  const { receipt } = state;
  const isPaid = receipt.direction === 'paid';

  async function handleShare() {
    try {
      await Share.share({
        message: t('receipt.shareText', {
          reference: receipt.reference,
          amount: formatMoney(receipt.amountMinor, receipt.currency),
          direction: isPaid ? t('receipt.sharePaid') : t('receipt.shareReceived'),
          name: receipt.counterpartyName,
          date: formatDateTime(receipt.confirmedAt),
        }),
      });
    } catch {
      // Closing the share sheet needs no message.
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <AppCard style={styles.card}>
        <View style={styles.badges}>
          <StatusBadge status="confirmed" />
          {receipt.isTest ? <TestBadge /> : null}
        </View>

        <CurrencyText
          type="amount"
          amountMinor={receipt.amountMinor}
          currency={receipt.currency}
          style={styles.center}
        />

        <View style={styles.details}>
          <Row
            label={isPaid ? t('receipt.paidTo') : t('receipt.receivedFrom')}
            value={receipt.counterpartyName}
          />
          <Row label={t('receipt.method')} value={receipt.providerName} />
          <Row label={t('receipt.date')} value={formatDateTime(receipt.confirmedAt)} />
          <Row label={t('receipt.receiptNumber')} value={receipt.reference} selectable />
          <Row
            label={t('receipt.providerReference')}
            value={receipt.providerReference}
            selectable
          />
        </View>
      </AppCard>

      <AppButton
        title={t('receipt.share')}
        icon="share-outline"
        variant="secondary"
        onPress={handleShare}
      />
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
  card: {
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
});
