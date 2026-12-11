import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  AppButton,
  AppCard,
  AppHeader,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';

import { CollectionCard } from './collection-card';
import { useCollections } from './use-collections';

export default function CollectionsScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { state, refreshing, reload, refresh } = useCollections();

  const header = (
    <AppHeader
      title={t('collections.title')}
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
          description={t(`collections.errors.${state.code}`, {
            defaultValue: t('collections.loadError'),
          })}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { items, canManage } = state;

  return (
    <ScreenContainer hasTabBar={false} refreshing={refreshing} onRefresh={refresh}>
      {header}

      <TestBanner />

      {canManage ? (
        <AppButton
          title={t('collections.newCollection')}
          icon="add-circle-outline"
          onPress={() => router.push('/collections/new')}
        />
      ) : null}

      {items.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="people-outline"
            title={t('collections.emptyTitle')}
            description={t('collections.emptyBody')}
          />
        </AppCard>
      ) : (
        <View style={{ gap: Spacing.three }}>
          {items.map((item) => (
            <CollectionCard
              key={item.collection.id}
              item={item}
              onPress={() =>
                router.push({
                  pathname: '/collections/[id]',
                  params: { id: item.collection.id },
                })
              }
            />
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}
