import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SectionHeader, TestBadge } from '@/components/ui';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ProviderConnection, ProviderStatus } from '@/types/domain';

const STATUS_TONE: Record<ProviderStatus, ThemeColor> = {
  connected: 'successText',
  action_required: 'warningText',
  disabled: 'textSecondary',
  unavailable: 'textSecondary',
};

export type PaymentMethodsProps = {
  providers: ProviderConnection[];
};

export function PaymentMethods({ providers }: PaymentMethodsProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View style={{ gap: Spacing.three }}>
      <SectionHeader title={t('home.paymentMethods')} />

      {providers.length === 0 ? (
        <ThemedText themeColor="textSecondary">{t('home.noProviders')}</ThemedText>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.list}
        >
          {providers.map((provider) => (
            <View
              key={provider.id}
              accessible
              accessibilityLabel={`${provider.name}, ${t(`providerStatus.${provider.status}`)}`}
              style={[
                styles.chip,
                { backgroundColor: theme.backgroundElement, borderColor: theme.border },
              ]}
            >
              <View style={styles.chipHeader}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {provider.name}
                </ThemedText>
                {provider.isTest ? <TestBadge /> : null}
              </View>
              <ThemedText type="small" themeColor={STATUS_TONE[provider.status]}>
                {t(`providerStatus.${provider.status}`)}
              </ThemedText>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.two + Spacing.one,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    gap: Spacing.one,
    minWidth: 150,
  },
  chipHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
