import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, AppInput, IconCircle, ScreenContainer } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { MAX_NAME_LENGTH, MIN_NAME_LENGTH } from '@/lib/limits';
import { useAuth } from '@/session/session-context';
import type { WorkspaceKind } from '@/types/domain';

import { authErrorMessage } from './auth-errors';

export default function OnboardingScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { user, createWorkspace, signOut } = useAuth();

  const [kind, setKind] = useState<WorkspaceKind>('business');
  const [businessName, setBusinessName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleContinue() {
    setSubmitError(undefined);
    // A personal account takes the person's own name.
    const name = (kind === 'business' ? businessName : (user?.fullName ?? '')).trim();
    if (name.length < MIN_NAME_LENGTH || name.length > MAX_NAME_LENGTH) {
      setNameError(t('auth.errors.invalid_name'));
      return;
    }
    setNameError(undefined);

    setSubmitting(true);
    try {
      // The navigator moves into the app on its own once the workspace exists.
      await createWorkspace({ name, kind });
    } catch (e) {
      setSubmitError(authErrorMessage(t, e));
      setSubmitting(false);
    }
  }

  const options: { value: WorkspaceKind; icon: 'storefront-outline' | 'person-outline' }[] = [
    { value: 'business', icon: 'storefront-outline' },
    { value: 'personal', icon: 'person-outline' },
  ];

  return (
    <ScreenContainer hasTabBar={false}>
      <View style={styles.intro}>
        <ThemedText type="title">
          {t('auth.onboarding.title', { name: user?.fullName ?? '' })}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{t('auth.onboarding.subtitle')}</ThemedText>
      </View>

      <View style={styles.options}>
        {options.map((option) => {
          const selected = kind === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setKind(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={t(`auth.onboarding.${option.value}`)}
              style={[
                styles.option,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: selected ? theme.primary : theme.border,
                },
              ]}
            >
              <IconCircle name={option.icon} size={44} />
              <View style={styles.optionText}>
                <ThemedText type="subtitle">{t(`auth.onboarding.${option.value}`)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t(`auth.onboarding.${option.value}Body`)}
                </ThemedText>
              </View>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={24}
                color={selected ? theme.primary : theme.muted}
              />
            </Pressable>
          );
        })}
      </View>

      {kind === 'business' ? (
        <AppInput
          label={t('auth.onboarding.businessName')}
          placeholder={t('auth.onboarding.businessNamePlaceholder')}
          value={businessName}
          onChangeText={(value) => {
            setBusinessName(value);
            setNameError(undefined);
          }}
          error={nameError}
          maxLength={MAX_NAME_LENGTH}
        />
      ) : null}

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('auth.onboarding.continue')}
        size="lg"
        loading={submitting}
        onPress={handleContinue}
      />
      <AppButton title={t('auth.logout.button')} variant="ghost" onPress={() => void signOut()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  intro: {
    gap: Spacing.one,
  },
  options: {
    gap: Spacing.three,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 2,
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },
  optionText: {
    flex: 1,
    gap: Spacing.half,
  },
});
