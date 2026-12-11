import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { rememberChallenge } from '@/auth/flow-store';
import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppHeader,
  AppInput,
  ScreenContainer,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { services } from '@/services';

import { authErrorMessage, passwordProblemMessage } from './auth-errors';

export default function RegisterScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{
    name?: string;
    phone?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleRegister() {
    setSubmitError(undefined);
    const name = fullName.trim();
    const normalized = normalizeEthiopianPhone(phone);

    const next = {
      name:
        name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH
          ? t('auth.errors.invalid_name')
          : undefined,
      phone: normalized === null ? t('auth.errors.invalid_phone') : undefined,
      password: passwordProblemMessage(t, password),
      confirm: password !== confirm ? t('auth.errors.password_mismatch') : undefined,
    };
    setErrors(next);
    if (next.name || next.phone || next.password || next.confirm || normalized === null) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await services.auth.register({ fullName: name, phone, password });
      rememberChallenge('register', result.phone, result);
      router.push({ pathname: '/verify', params: { phone: result.phone } });
    } catch (e) {
      setSubmitError(authErrorMessage(t, e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.createAccount')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.registerTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.registerSubtitle')}</ThemedText>
      </View>

      <AppInput
        label={t('auth.fullName')}
        autoComplete="name"
        value={fullName}
        onChangeText={(value) => {
          setFullName(value);
          setErrors((e) => ({ ...e, name: undefined }));
        }}
        error={errors.name}
      />
      <AppInput
        label={t('auth.phone')}
        placeholder="09XXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setErrors((e) => ({ ...e, phone: undefined }));
        }}
        error={errors.phone}
        helperText={t('auth.phoneHint')}
      />
      <AppInput
        label={t('auth.password')}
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

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('auth.createAccount')}
        size="lg"
        loading={submitting}
        onPress={handleRegister}
      />

      <View style={styles.footer}>
        <ThemedText themeColor="textSecondary">{t('auth.haveAccount')}</ThemedText>
        <Pressable onPress={() => router.replace('/login')} accessibilityRole="link" hitSlop={8}>
          <ThemedText type="linkPrimary">{t('auth.login')}</ThemedText>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
