import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppCard, TestBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatRemaining } from '@/lib/time';

import { authErrorMessage } from './auth-errors';
import type { useOtpChallenge } from './use-otp-challenge';

export type OtpPanelProps = {
  otp: ReturnType<typeof useOtpChallenge>;
};

/** Shows the test code (test mode only) and the "Resend code" control. */
export function OtpPanel({ otp }: OtpPanelProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.container}>
      {otp.challenge?.testCode ? (
        <AppCard style={styles.testCard}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{t('auth.testCodeTitle')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('auth.testCodeBody', { code: otp.challenge.testCode })}
          </ThemedText>
        </AppCard>
      ) : null}

      {otp.error ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {authErrorMessage(t, otp.error)}
        </ThemedText>
      ) : null}

      <AppButton
        title={
          otp.secondsLeft > 0
            ? t('auth.resendIn', { time: formatRemaining(otp.secondsLeft * 1000) })
            : t('auth.resend')
        }
        variant="secondary"
        loading={otp.resending}
        disabled={!otp.canResend}
        onPress={otp.resend}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  testCard: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
