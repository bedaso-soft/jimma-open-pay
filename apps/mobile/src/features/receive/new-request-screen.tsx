import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppHeader,
  AppInput,
  ChoiceChips,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import {
  DEFAULT_EXPIRY_MINUTES,
  EXPIRY_OPTIONS_MINUTES,
  MAX_DESCRIPTION_LENGTH,
  MAX_ORDER_REFERENCE_LENGTH,
  MAX_REQUEST_MINOR,
} from '@/lib/limits';
import { parseAmountToMinor } from '@/lib/money';
import { services } from '@/services';

export default function NewRequestScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [orderReference, setOrderReference] = useState('');
  const [expiry, setExpiry] = useState<number>(DEFAULT_EXPIRY_MINUTES);
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const expiryOptions = EXPIRY_OPTIONS_MINUTES.map((minutes) => ({
    value: minutes as number,
    label: t(`receive.expiry${minutes}`),
  }));

  async function handleCreate() {
    setSubmitError(undefined);

    const amountMinor = parseAmountToMinor(amount);
    if (amountMinor === null || amountMinor <= 0) {
      setAmountError(t('receive.errors.amountRequired'));
      return;
    }
    if (amountMinor > MAX_REQUEST_MINOR) {
      setAmountError(t('receive.errors.amountTooLarge'));
      return;
    }
    setAmountError(undefined);

    setSubmitting(true);
    try {
      const request = await services.receive.createRequest({
        amountMinor,
        description,
        orderReference,
        expiresInMinutes: expiry,
      });
      router.replace({ pathname: '/receive/[id]', params: { id: request.id } });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      setSubmitError(
        code === 'forbidden'
          ? t('receive.errors.forbidden')
          : code === 'invalid_amount'
            ? t('receive.errors.amountTooLarge')
            : t('receive.errors.failed'),
      );
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('receive.createTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <TestBanner />

      <AppInput
        label={t('receive.amount')}
        prefix="ETB"
        mode="amount"
        placeholder="0.00"
        value={amount}
        onChangeText={(value) => {
          setAmount(value);
          setAmountError(undefined);
        }}
        error={amountError}
        autoFocus
      />

      <AppInput
        label={`${t('receive.description')} (${t('receive.optional')})`}
        placeholder={t('receive.descriptionPlaceholder')}
        value={description}
        onChangeText={setDescription}
        maxLength={MAX_DESCRIPTION_LENGTH}
      />

      <AppInput
        label={`${t('receive.orderReference')} (${t('receive.optional')})`}
        value={orderReference}
        onChangeText={setOrderReference}
        maxLength={MAX_ORDER_REFERENCE_LENGTH}
        autoCapitalize="characters"
      />

      <ChoiceChips
        label={t('receive.expiry')}
        options={expiryOptions}
        value={expiry}
        onChange={setExpiry}
      />

      {submitError ? (
        <ThemedText
          type="small"
          themeColor="dangerText"
          accessibilityRole="alert"
          style={styles.error}
        >
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('receive.create')}
        size="lg"
        loading={submitting}
        onPress={handleCreate}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  error: {
    marginTop: -Spacing.two,
  },
});
