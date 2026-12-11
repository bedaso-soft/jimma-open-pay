import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatPhone } from '@/lib/phone';
import { services } from '@/services';
import { useAuth } from '@/session/session-context';

import { authErrorMessage } from './auth-errors';
import { OtpPanel } from './otp-panel';
import { useOtpChallenge } from './use-otp-challenge';

export default function VerifyScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { finishSignIn } = useAuth();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const otp = useOtpChallenge('register', phone);

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleVerify() {
    setError(undefined);
    setSubmitting(true);
    try {
      const session = await services.auth.verifyRegistration({ phone, code });
      // The navigator moves on (to onboarding, or the app) once this finishes.
      await finishSignIn(session.refreshToken);
    } catch (e) {
      setError(authErrorMessage(t, e));
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.verifyTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.verifyTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t('auth.verifySubtitle', { phone: formatPhone(phone) })}
        </ThemedText>
      </View>

      <AppInput
        label={t('auth.code')}
        placeholder="000000"
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        value={code}
        onChangeText={(value) => {
          setCode(value.replace(/\D/g, ''));
          setError(undefined);
        }}
        error={error}
        autoFocus
      />

      <AppButton
        title={t('auth.verify')}
        size="lg"
        loading={submitting}
        disabled={code.length !== 6}
        onPress={handleVerify}
      />

      <OtpPanel otp={otp} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
});
