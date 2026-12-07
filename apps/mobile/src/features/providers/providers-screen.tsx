import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  ErrorState,
  IconCircle,
  ListRow,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ProviderStatus } from '@/types/domain';

import { useProviders } from './use-providers';

const STATUS_TONE: Record<ProviderStatus, ThemeColor> = {
  connected: 'successText',
  action_required: 'warningText',
  disabled: 'textSecondary',
  unavailable: 'textSecondary',
};

export default function ProvidersScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { state, busyId, actionFailed, reload, connect, finishSetup, setEnabled } =
    useProviders();

  const header = (
    <AppHeader
      title={t('providers.title')}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t('providers.loadError')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { connected, available, canManage } = state.data;

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <ThemedText themeColor="textSecondary">{t('providers.intro')}</ThemedText>

      {!canManage ? (
        <AppCard>
          <ThemedText type="small">{t('providers.readOnly')}</ThemedText>
        </AppCard>
      ) : null}

      {actionFailed ? (
        <ThemedText
          type="small"
          themeColor="dangerText"
          accessibilityRole="alert"
        >
          {t('providers.actionError')}
        </ThemedText>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={t('providers.connected')} />
        <AppCard padded={false}>
          {connected.map((provider, index) => {
            const busy = busyId === provider.id;
            const needsSetup = provider.status === 'action_required';
            const canToggle =
              provider.status === 'connected' || provider.status === 'disabled';

            return (
              <ListRow
                key={provider.id}
                showDivider={index < connected.length - 1}
                leading={<IconCircle name="card-outline" size={44} />}
                title={
                  <View style={styles.titleRow}>
                    <ThemedText style={styles.title} numberOfLines={1}>
                      {provider.name}
                    </ThemedText>
                    {provider.isTest ? <TestBadge /> : null}
                  </View>
                }
                subtitle={t(`providerStatus.${provider.status}`)}
                trailing={
                  canManage ? (
                    needsSetup ? (
                      <AppButton
                        title={t('providers.finishSetup')}
                        variant="secondary"
                        fullWidth={false}
                        loading={busy}
                        disabled={busyId !== null}
                        onPress={() => finishSetup(provider.id)}
                      />
                    ) : canToggle ? (
                      <Switch
                        value={provider.status === 'connected'}
                        disabled={busyId !== null}
                        onValueChange={(value) => setEnabled(provider.id, value)}
                        trackColor={{ false: theme.border, true: theme.primary }}
                        thumbColor={theme.backgroundElement}
                        accessibilityLabel={provider.name}
                      />
                    ) : null
                  ) : (
                    <ThemedText
                      type="small"
                      themeColor={STATUS_TONE[provider.status]}
                    >
                      {t(`providerStatus.${provider.status}`)}
                    </ThemedText>
                  )
                }
              />
            );
          })}
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('providers.available')} />
        {available.length === 0 ? (
          <ThemedText themeColor="textSecondary">
            {t('providers.noneAvailable')}
          </ThemedText>
        ) : (
          <AppCard padded={false}>
            {available.map((provider, index) => (
              <ListRow
                key={provider.id}
                showDivider={index < available.length - 1}
                leading={<IconCircle name="add-circle-outline" size={44} />}
                title={
                  <View style={styles.titleRow}>
                    <ThemedText style={styles.title} numberOfLines={1}>
                      {provider.name}
                    </ThemedText>
                    <TestBadge />
                  </View>
                }
                trailing={
                  canManage ? (
                    <AppButton
                      title={t('providers.connect')}
                      variant="secondary"
                      fullWidth={false}
                      loading={busyId === provider.id}
                      disabled={busyId !== null}
                      onPress={() => connect(provider.id)}
                    />
                  ) : null
                }
              />
            ))}
          </AppCard>
        )}
      </View>

      <AppCard>
        <ThemedText type="small" themeColor="textSecondary">
          {t('providers.note')}
        </ThemedText>
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.three,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
});
