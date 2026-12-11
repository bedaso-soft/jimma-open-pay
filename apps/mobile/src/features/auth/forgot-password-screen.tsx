import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { rememberChallenge } from '@/auth/flow-store';
import { ThemedText } from '@/components/themed-text';
import { AppButton, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { services } from '@/services';

import { authErrorMessage } from './auth-errors';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleSend() {
    if (normalizeEthiopianPhone(phone) === null) {
      setError(t('auth.errors.invalid_phone'));
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const result = await services.auth.requestPasswordReset({ phone });
      rememberChallenge('reset', result.phone, result);
      router.push({ pathname: '/reset-password', params: { phone: result.phone } });
    } catch (e) {
      setError(authErrorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.forgotTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.forgotTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.forgotSubtitle')}</ThemedText>
      </View>

      <AppInput
        label={t('auth.phone')}
        placeholder="09XXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setError(undefined);
        }}
        error={error}
        autoFocus
      />

      <AppButton
        title={t('auth.sendCode')}
        size="lg"
        loading={submitting}
        disabled={phone.trim() === ''}
        onPress={handleSend}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
});
