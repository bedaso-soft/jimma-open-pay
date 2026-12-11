import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  ConfirmationDialog,
  CurrencyText,
  ErrorState,
  LoadingIndicator,
  QrCode,
  ScreenContainer,
  StatusBadge,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useCountdown } from '@/hooks/use-countdown';
import { formatMoney } from '@/lib/money';
import { buildRequestLink } from '@/lib/payment-links';
import { formatRemaining } from '@/lib/time';

import { requestBadge } from './request-status';
import { ShareActions } from './share-actions';
import { useRequest } from './use-request';

export default function RequestDetailScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, busy, errorCode, reload, refreshSilently, cancel, simulatePayment } =
    useRequest(id);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Hooks must run on every render, so the countdown is set up before any early return.
  const pendingExpiry =
    state.status === 'ready' && state.data.status === 'pending'
      ? state.data.expiresAt
      : null;
  const { remainingMs } = useCountdown(pendingExpiry, refreshSilently);

  const header = (
    <AppHeader
      title={t('receive.requestTitle')}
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
          description={t('receive.errors.loadFailed')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const request = state.data;
  const badge = requestBadge(request.status);
  const isPending = request.status === 'pending';
  const link = buildRequestLink(request.token);

  const note =
    request.status === 'paid'
      ? t('receive.paidNote')
      : request.status === 'expired'
        ? t('receive.expiredNote')
        : request.status === 'cancelled'
          ? t('receive.cancelledNote')
          : null;

  const errorText =
    errorCode === null
      ? null
      : errorCode === 'forbidden'
        ? t('receive.errors.forbidden')
        : t('receive.errors.failed');

  async function handleCancel() {
    await cancel();
    setConfirmCancel(false);
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.card}>
        <View style={styles.badges}>
          <StatusBadge
            status={badge.status}
            label={badge.labelKey ? t(badge.labelKey) : undefined}
          />
          {request.isTest ? <TestBadge /> : null}
        </View>

        <CurrencyText
          type="amount"
          amountMinor={request.amountMinor}
          currency={request.currency}
          style={styles.center}
        />

        {request.description ? (
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {request.description}
          </ThemedText>
        ) : null}

        {isPending ? (
          <>
            <QrCode value={link} label={t('receive.requestTitle')} />
            {remainingMs !== null ? (
              <ThemedText type="smallBold" themeColor="warningText" style={styles.center}>
                {t('receive.expiresIn')} {formatRemaining(remainingMs)}
              </ThemedText>
            ) : null}
          </>
        ) : note ? (
          <ThemedText type="smallBold" style={styles.center}>
            {note}
          </ThemedText>
        ) : null}

        <View style={styles.details}>
          <InfoRow label={t('receive.reference')} value={request.reference} />
          {request.orderReference ? (
            <InfoRow label={t('receive.orderNumber')} value={request.orderReference} />
          ) : null}
        </View>
      </AppCard>

      {isPending ? (
        <>
          <ShareActions
            link={link}
            message={t('receive.shareRequest', {
              amount: formatMoney(request.amountMinor, request.currency),
            })}
          />
          <AppButton
            title={t('receive.cancelRequest')}
            variant="danger"
            disabled={busy !== null}
            onPress={() => setConfirmCancel(true)}
          />
        </>
      ) : null}

      {request.status === 'paid' && request.transactionId ? (
        <AppButton
          title={t('receipt.view')}
          icon="receipt-outline"
          onPress={() =>
            router.push({
              pathname: '/receipt/[id]',
              params: { id: request.transactionId ?? '' },
            })
          }
        />
      ) : null}

      {errorText ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {errorText}
        </ThemedText>
      ) : null}

      {isPending && request.isTest ? (
        <AppCard style={styles.testCard}>
          <View style={styles.badges}>
            <ThemedText type="smallBold">{t('receive.testToolsTitle')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('receive.testToolsBody')}
          </ThemedText>
          <AppButton
            title={t('receive.simulate')}
            variant="secondary"
            loading={busy === 'simulate'}
            disabled={busy !== null}
            onPress={simulatePayment}
          />
        </AppCard>
      ) : null}

      <ConfirmationDialog
        visible={confirmCancel}
        title={t('receive.cancelConfirmTitle')}
        message={t('receive.cancelConfirmBody')}
        confirmLabel={t('receive.cancelRequest')}
        cancelLabel={t('receive.keepRequest')}
        destructive
        loading={busy === 'cancel'}
        onConfirm={handleCancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </ScreenContainer>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" selectable>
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
    gap: Spacing.two,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  testCard: {
    gap: Spacing.two,
  },
});
