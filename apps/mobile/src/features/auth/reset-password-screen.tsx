import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatPhone } from '@/lib/phone';
import { services } from '@/services';

import { authErrorMessage, passwordProblemMessage } from './auth-errors';
import { OtpPanel } from './otp-panel';
import { useOtpChallenge } from './use-otp-challenge';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const otp = useOtpChallenge('reset', phone);

  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ code?: string; password?: string; confirm?: string }>(
    {},
  );
  const [submitting, setSubmitting] = useState(false);

  async function handleReset() {
    const next = {
      password: passwordProblemMessage(t, password),
      confirm: password !== confirm ? t('auth.errors.password_mismatch') : undefined,
      code: undefined as string | undefined,
    };
    setErrors(next);
    if (next.password || next.confirm) {
      return;
    }

    setSubmitting(true);
    try {
      await services.auth.resetPassword({ phone, code, newPassword: password });
      router.replace({ pathname: '/login', params: { reset: '1' } });
    } catch (e) {
      setErrors({ code: authErrorMessage(t, e) });
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.resetTitle')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.resetTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {t('auth.resetSubtitle', { phone: formatPhone(phone) })}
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
          setErrors((e) => ({ ...e, code: undefined }));
        }}
        error={errors.code}
      />
      <AppInput
        label={t('auth.newPassword')}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setErrors((e) => ({ ...e, password: undefined }));
        }}
        error={errors.password}
        helperText={t('auth.passwordRules')}
      />
      <AppInput
        label={t('auth.confirmPassword')}
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={(value) => {
          setConfirm(value);
          setErrors((e) => ({ ...e, confirm: undefined }));
        }}
        error={errors.confirm}
      />

      <AppButton
        title={t('auth.resetSubmit')}
        size="lg"
        loading={submitting}
        disabled={code.length !== 6}
        onPress={handleReset}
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
