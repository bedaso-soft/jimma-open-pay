import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  ScreenContainer,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { normalizeEthiopianPhone } from '@/lib/phone';
import { services } from '@/services';
import { useAuth } from '@/session/session-context';

import { authErrorMessage } from './auth-errors';

// Test mode only: the demo account that ships with the simulated server.
const DEMO_PHONE = '0911000000';
const DEMO_PASSWORD = 'Demo@1234';

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { finishSignIn } = useAuth();
  const params = useLocalSearchParams<{ reset?: string }>();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
    setError(undefined);
    const normalized = normalizeEthiopianPhone(phone);
    if (normalized === null) {
      setPhoneError(t('auth.errors.invalid_phone'));
      return;
    }
    setPhoneError(undefined);

    setSubmitting(true);
    try {
      const session = await services.auth.signIn({ phone, password });
      // The navigator switches to the app on its own once the session is loaded.
      await finishSignIn(session.refreshToken);
    } catch (e) {
      if (e instanceof Error && e.message === 'not_verified') {
        // The password was right but the phone was never confirmed.
        router.push({ pathname: '/verify', params: { phone: normalized } });
      } else {
        setError(authErrorMessage(t, e));
      }
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('auth.login')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <View style={styles.intro}>
        <ThemedText type="title">{t('auth.loginTitle')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.loginSubtitle')}</ThemedText>
      </View>

      {params.reset === '1' ? (
        <AppCard>
          <ThemedText type="smallBold" themeColor="successText">
            {t('auth.resetDone')}
          </ThemedText>
        </AppCard>
      ) : null}

      <AppInput
        label={t('auth.phone')}
        placeholder="09XXXXXXXX"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setPhoneError(undefined);
        }}
        error={phoneError}
      />
      <AppInput
        label={t('auth.password')}
        secureTextEntry
        autoComplete="password"
        textContentType="password"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          setError(undefined);
        }}
        error={error}
      />

      <Pressable
        onPress={() => router.push('/forgot-password')}
        accessibilityRole="link"
        hitSlop={8}
        style={styles.forgot}
      >
        <ThemedText type="linkPrimary">{t('auth.forgot')}</ThemedText>
      </Pressable>

      <AppButton
        title={t('auth.login')}
        size="lg"
        loading={submitting}
        disabled={phone.trim() === '' || password === ''}
        onPress={handleLogin}
      />

      <AppCard style={styles.demo}>
        <View style={styles.row}>
          <ThemedText type="smallBold">{t('auth.demoTitle')}</ThemedText>
          <TestBadge />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('auth.demoBody', { phone: DEMO_PHONE, password: DEMO_PASSWORD })}
        </ThemedText>
        <AppButton
          title={t('auth.demoFill')}
          variant="secondary"
          onPress={() => {
            setPhone(DEMO_PHONE);
            setPassword(DEMO_PASSWORD);
            setError(undefined);
            setPhoneError(undefined);
          }}
        />
      </AppCard>

      <View style={styles.footer}>
        <ThemedText themeColor="textSecondary">{t('auth.noAccount')}</ThemedText>
        <Pressable onPress={() => router.replace('/register')} accessibilityRole="link" hitSlop={8}>
          <ThemedText type="linkPrimary">{t('auth.createAccount')}</ThemedText>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
  forgot: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.two,
  },
  demo: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
