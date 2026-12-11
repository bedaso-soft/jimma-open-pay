import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import {
  AppHeader,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';

import { CareFundView } from './care-fund-view';
import { IqubView } from './iqub-view';
import { ShareCard } from './share-card';
import { useCollection } from './use-collection';

export default function CollectionDetailScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ctrl = useCollection(id);
  const { state } = ctrl;

  const header = (title: string) => (
    <AppHeader
      title={title}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header(t('collections.title'))}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header(t('collections.title'))}
        <ErrorState
          title={t('home.errorTitle')}
          description={t(`collections.errors.${state.code}`, {
            defaultValue: t('collections.loadError'),
          })}
          retryLabel={t('common.retry')}
          onRetry={ctrl.reload}
        />
      </ScreenContainer>
    );
  }

  const { detail } = state;

  return (
    <ScreenContainer
      hasTabBar={false}
      refreshing={ctrl.refreshing}
      onRefresh={ctrl.refresh}
    >
      {header(detail.collection.name)}

      <TestBanner />

      {detail.collection.description ? (
        <ThemedText themeColor="textSecondary">{detail.collection.description}</ThemedText>
      ) : null}

      {detail.kind === 'care_fund' ? (
        <>
          {ctrl.errorCode ? (
            <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
              {t(`collections.errors.${ctrl.errorCode}`, {
                defaultValue: t('collections.errors.failed'),
              })}
            </ThemedText>
          ) : null}
          <CareFundView detail={detail} ctrl={ctrl} />
        </>
      ) : (
        <IqubView detail={detail} ctrl={ctrl} />
      )}

      <ShareCard collection={detail.collection} />
    </ScreenContainer>
  );
}
