import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppCard, AppHeader, AppInput, ScreenContainer } from '@/components/ui';
import { services } from '@/services';
import { useAuth } from '@/session/session-context';

import { authErrorMessage, passwordProblemMessage } from './auth-errors';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { replaceRefreshToken } = useAuth();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string; confirm?: string }>({});
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleChange() {
    setDone(false);
    const problems = {
      current: undefined as string | undefined,
      next: passwordProblemMessage(t, next),
      confirm: next !== confirm ? t('auth.errors.password_mismatch') : undefined,
    };
    setErrors(problems);
    if (problems.next || problems.confirm) {
      return;
    }

    setSubmitting(true);
    try {
      // The other devices are signed out; this one gets a fresh token.
      const session = await services.auth.changePassword({
        currentPassword: current,
        newPassword: next,
      });
      await replaceRefreshToken(session.refreshToken);
      setCurrent('');
      setNext('');
      setConfirm('');
      setDone(true);
    } catch (e) {
      setErrors({ current: authErrorMessage(t, e) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.changePassword.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <AppInput
        label={t('auth.currentPassword')}
        secureTextEntry
        autoComplete="current-password"
        value={current}
        onChangeText={(value) => {
          setCurrent(value);
          setErrors((e) => ({ ...e, current: undefined }));
        }}
        error={errors.current}
      />
      <AppInput
        label={t('auth.newPassword')}
        secureTextEntry
        autoComplete="new-password"
        value={next}
        onChangeText={(value) => {
          setNext(value);
          setErrors((e) => ({ ...e, next: undefined }));
        }}
        error={errors.next}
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

      <ThemedText type="small" themeColor="textSecondary">
        {t('auth.changePassword.hint')}
      </ThemedText>

      {done ? (
        <AppCard>
          <ThemedText type="smallBold" themeColor="successText" accessibilityRole="alert">
            {t('auth.changePassword.done')}
          </ThemedText>
        </AppCard>
      ) : null}

      <AppButton
        title={t('auth.changePassword.submit')}
        size="lg"
        loading={submitting}
        disabled={current === '' || next === '' || confirm === ''}
        onPress={handleChange}
      />
    </ScreenContainer>
  );
}
