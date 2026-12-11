import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  CurrencyText,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { usePaymentStatus } from './use-payment-status';

export default function PaymentStatusScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { attempt, loadFailed, checking, refresh } = usePaymentStatus(id);

  if (attempt === null) {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {loadFailed ? (
          <ErrorState
            title={t('home.errorTitle')}
            description={t('receive.errors.loadFailed')}
            retryLabel={t('common.retry')}
            onRetry={refresh}
          />
        ) : (
          <LoadingIndicator label={t('common.loading')} />
        )}
      </ScreenContainer>
    );
  }

  const goHome = () => router.replace('/');

  // Success is only ever shown for "confirmed", which the server sets after verification.
  let title: string;
  let body: string;
  let tone: ThemeColor;
  let textTone: ThemeColor;

  switch (attempt.status) {
    case 'confirmed':
      title = t('pay.status.confirmedTitle');
      body = t('pay.status.confirmedBody');
      tone = 'success';
      textTone = 'successText';
      break;
    case 'failed':
      title = t('pay.status.failedTitle');
      body = t('pay.status.failedBody');
      tone = 'danger';
      textTone = 'dangerText';
      break;
    case 'pending':
      title = t('pay.status.pendingTitle');
      body =
        attempt.pendingReason === 'provider_timeout'
          ? t('pay.status.pendingTimeout')
          : t('pay.status.pendingDelayed');
      tone = 'warning';
      textTone = 'warningText';
      break;
    case 'processing':
    default:
      title = t('pay.status.processingTitle');
      body = t('pay.status.processingBody');
      tone = 'primary';
      textTone = 'primary';
      break;
  }

  const iconName =
    attempt.status === 'confirmed'
      ? 'checkmark-circle'
      : attempt.status === 'failed'
        ? 'close-circle'
        : 'time';

  return (
    <ScreenContainer hasTabBar={false}>
      <TestBanner />

      <View style={styles.hero} accessibilityLiveRegion="polite">
        <View style={[styles.iconCircle, { backgroundColor: `${theme[tone]}26` }]}>
          {attempt.status === 'processing' ? (
            <ActivityIndicator size="large" color={theme.primary} />
          ) : (
            <Ionicons name={iconName} size={48} color={theme[tone]} />
          )}
        </View>
        <ThemedText type="title" themeColor={textTone} style={styles.center}>
          {title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {body}
        </ThemedText>
      </View>

      <AppCard style={styles.summary}>
        <View style={styles.badgeRow}>{attempt.isTest ? <TestBadge /> : null}</View>
        <CurrencyText
          type="amount"
          amountMinor={attempt.amountMinor}
          currency={attempt.currency}
          style={styles.center}
        />
        <Row label={t('pay.summaryTo')} value={attempt.receiverName} />
        <Row label={t('pay.summaryMethod')} value={attempt.providerName} />
      </AppCard>

      {attempt.duplicateCallbackIgnored ? (
        <AppCard>
          <ThemedText type="small" themeColor="testText">
            {t('pay.status.duplicateNote')}
          </ThemedText>
        </AppCard>
      ) : null}

      {attempt.status === 'confirmed' ? (
        <View style={styles.actions}>
          <AppButton
            title={t('pay.status.viewReceipt')}
            icon="receipt-outline"
            size="lg"
            onPress={() =>
              router.push({
                pathname: '/receipt/[id]',
                params: { id: attempt.transactionId },
              })
            }
          />
          <AppButton title={t('pay.status.done')} variant="ghost" onPress={goHome} />
        </View>
      ) : attempt.status === 'failed' ? (
        <View style={styles.actions}>
          <AppButton
            title={t('pay.status.tryAgain')}
            size="lg"
            onPress={() => router.replace('/pay')}
          />
          <AppButton title={t('pay.status.backHome')} variant="ghost" onPress={goHome} />
        </View>
      ) : (
        <View style={styles.actions}>
          {attempt.status === 'pending' ? (
            <AppButton
              title={t('pay.status.checkAgain')}
              variant="secondary"
              loading={checking}
              onPress={refresh}
            />
          ) : null}
          <AppButton title={t('pay.status.backHome')} variant="ghost" onPress={goHome} />
        </View>
      )}
    </ScreenContainer>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.rowValue} numberOfLines={1}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: Spacing.three,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  summary: {
    gap: Spacing.two,
  },
  badgeRow: {
    alignItems: 'center',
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
  actions: {
    gap: Spacing.two,
  },
});
