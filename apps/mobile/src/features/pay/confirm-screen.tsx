import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  ChoiceChips,
  CurrencyText,
  EmptyState,
  IconCircle,
  ListRow,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useCountdown } from '@/hooks/use-countdown';
import { useTheme } from '@/hooks/use-theme';
import { newIdempotencyKey } from '@/lib/idempotency';
import { MAX_PAYMENT_MINOR } from '@/lib/limits';
import { formatMoney, parseAmountToMinor } from '@/lib/money';
import { formatRemaining } from '@/lib/time';
import { services } from '@/services';
import type { PaymentScenario } from '@/types/domain';

import { usePayTarget } from './use-pay-target';

const SCENARIOS: PaymentScenario[] = [
  'success',
  'delayed',
  'failed',
  'timeout',
  'duplicate',
];

export default function ConfirmScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { kind, token } = useLocalSearchParams<{
    kind: 'receiver' | 'request';
    token: string;
  }>();
  const { state } = usePayTarget(kind, token);

  const [amountText, setAmountText] = useState('');
  const [providerId, setProviderId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<PaymentScenario>('success');
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  // One key per payment. It changes whenever the payment's details change, so
  // a retry of the SAME payment is safe but an edited payment is a new one.
  const idempotencyKey = useRef(newIdempotencyKey());
  function touch() {
    idempotencyKey.current = newIdempotencyKey();
    setSubmitError(undefined);
  }

  const expiresAt =
    state.status === 'ready' ? (state.target.request?.expiresAt ?? null) : null;
  const { remainingMs } = useCountdown(expiresAt);

  const header = (
    <AppHeader
      title={t('pay.confirmTitle')}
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
        <EmptyState
          icon="alert-circle-outline"
          title={t(`pay.errors.${state.code}`, { defaultValue: t('pay.errors.failed') })}
          actionLabel={t('common.back')}
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const { target } = state;
  const fixed = target.request;
  const selected = target.acceptedProviders.find((p) => p.id === providerId) ?? null;
  const chosenProvider = selected ?? target.acceptedProviders[0] ?? null;
  const amountMinor = fixed ? fixed.amountMinor : parseAmountToMinor(amountText);
  const canPay =
    chosenProvider !== null && amountMinor !== null && amountMinor > 0 && !submitting;

  async function handlePay() {
    if (chosenProvider === null) {
      return;
    }
    if (amountMinor === null || amountMinor <= 0) {
      setAmountError(t('pay.errors.amountRequired'));
      return;
    }
    if (amountMinor > MAX_PAYMENT_MINOR) {
      setAmountError(t('pay.errors.amountTooLarge'));
      return;
    }

    setSubmitting(true);
    setSubmitError(undefined);
    try {
      const attempt = await services.pay.startPayment({
        kind,
        token,
        amountMinor,
        providerId: chosenProvider.id,
        idempotencyKey: idempotencyKey.current,
        scenario,
      });
      router.replace({ pathname: '/pay/status/[id]', params: { id: attempt.id } });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'failed';
      setSubmitError(t(`pay.errors.${code}`, { defaultValue: t('pay.errors.failed') }));
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.receiverCard}>
        <IconCircle name="storefront-outline" size={56} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('pay.payTo')}
        </ThemedText>
        <ThemedText type="subtitle" style={styles.center}>
          {target.receiverName}
        </ThemedText>
        {fixed?.description ? (
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {fixed.description}
          </ThemedText>
        ) : null}
      </AppCard>

      {fixed ? (
        <AppCard style={styles.amountCard}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('pay.amount')}
          </ThemedText>
          <CurrencyText type="amount" amountMinor={fixed.amountMinor} currency={fixed.currency} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
            {t('pay.fixedAmount')}
          </ThemedText>
          {remainingMs !== null ? (
            <ThemedText type="smallBold" themeColor="warningText">
              {t('pay.expiresIn')} {formatRemaining(remainingMs)}
            </ThemedText>
          ) : null}
        </AppCard>
      ) : (
        <AppInput
          label={t('pay.amount')}
          prefix="ETB"
          mode="amount"
          placeholder="0.00"
          value={amountText}
          onChangeText={(value) => {
            setAmountText(value);
            setAmountError(undefined);
            touch();
          }}
          error={amountError}
          autoFocus
        />
      )}

      <View style={styles.section}>
        <SectionHeader title={t('pay.method')} />
        {target.acceptedProviders.length === 0 ? (
          <ThemedText themeColor="textSecondary">{t('pay.noMethods')}</ThemedText>
        ) : (
          <AppCard padded={false}>
            {target.acceptedProviders.map((provider, index, list) => {
              const isSelected = chosenProvider?.id === provider.id;
              return (
                <ProviderOption
                  key={provider.id}
                  name={provider.name}
                  isTest={provider.isTest}
                  selected={isSelected}
                  showDivider={index < list.length - 1}
                  onPress={() => {
                    setProviderId(provider.id);
                    touch();
                  }}
                />
              );
            })}
          </AppCard>
        )}
      </View>

      <AppCard style={styles.testCard}>
        <View style={styles.row}>
          <ThemedText type="smallBold">{t('pay.scenarioTitle')}</ThemedText>
          <TestBadge />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('pay.scenarioBody')}
        </ThemedText>
        <ChoiceChips
          options={SCENARIOS.map((value) => ({
            value,
            label: t(`pay.scenario.${value}`),
          }))}
          value={scenario}
          onChange={(value) => {
            setScenario(value);
            touch();
          }}
        />
        <ThemedText type="small" themeColor="textSecondary">
          {t(`pay.scenarioHint.${scenario}`)}
        </ThemedText>
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('pay.reviewTitle')} />
        <AppCard style={styles.review}>
          <SummaryRow label={t('pay.summaryTo')} value={target.receiverName} />
          <SummaryRow label={t('pay.summaryMethod')} value={chosenProvider?.name ?? '-'} />
          <SummaryRow
            label={t('pay.summaryAmount')}
            value={amountMinor !== null && amountMinor > 0 ? formatMoney(amountMinor) : '-'}
          />
        </AppCard>
      </View>

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={
          amountMinor !== null && amountMinor > 0
            ? t('pay.payButton', { amount: formatMoney(amountMinor) })
            : t('pay.title')
        }
        size="lg"
        loading={submitting}
        disabled={!canPay}
        onPress={handlePay}
      />
    </ScreenContainer>
  );
}

function ProviderOption({
  name,
  isTest,
  selected,
  showDivider,
  onPress,
}: {
  name: string;
  isTest: boolean;
  selected: boolean;
  showDivider: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={name}
    >
      <ListRow
        showDivider={showDivider}
        leading={<IconCircle name="card-outline" size={44} />}
        title={
          <View style={styles.row}>
            <ThemedText style={styles.title} numberOfLines={1}>
              {name}
            </ThemedText>
            {isTest ? <TestBadge /> : null}
          </View>
        }
        trailing={<RadioMark selected={selected} />}
      />
    </Pressable>
  );
}

function RadioMark({ selected }: { selected: boolean }) {
  const theme = useTheme();
  return (
    <Ionicons
      name={selected ? 'radio-button-on' : 'radio-button-off'}
      size={24}
      color={selected ? theme.primary : theme.muted}
    />
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="smallBold" style={styles.summaryValue} numberOfLines={1}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  receiverCard: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  amountCard: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  center: {
    textAlign: 'center',
  },
  section: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
  testCard: {
    gap: Spacing.two,
    borderRadius: Radius.lg,
  },
  review: {
    gap: Spacing.two,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  summaryValue: {
    flexShrink: 1,
    textAlign: 'right',
  },
});
