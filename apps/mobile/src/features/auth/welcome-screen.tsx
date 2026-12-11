import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, ChoiceChips, ScreenContainer } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setAppLanguage, type AppLanguage } from '@/i18n';

const LANGUAGES: { value: AppLanguage; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'om', label: 'Afaan Oromoo' },
];

export default function WelcomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const language: AppLanguage = i18n.language === 'om' ? 'om' : 'en';

  return (
    <ScreenContainer hasTabBar={false}>
      <View style={styles.language}>
        <ChoiceChips
          options={LANGUAGES}
          value={language}
          onChange={(value) => void setAppLanguage(value)}
        />
      </View>

      <View style={styles.hero}>
        <View style={[styles.logo, { backgroundColor: theme.primaryLight }]}>
          <Ionicons name="wallet" size={48} color={theme.primary} />
        </View>
        <ThemedText type="title" style={styles.center}>
          Jimma Open Pay
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {t('auth.tagline')}
        </ThemedText>
      </View>

      <View style={styles.actions}>
        <AppButton
          title={t('auth.createAccount')}
          size="lg"
          onPress={() => router.push('/register')}
        />
        <AppButton
          title={t('auth.login')}
          variant="secondary"
          size="lg"
          onPress={() => router.push('/login')}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  language: {
    alignItems: 'flex-end',
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.five,
  },
  logo: {
    width: 104,
    height: 104,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    gap: Spacing.three,
  },
});
