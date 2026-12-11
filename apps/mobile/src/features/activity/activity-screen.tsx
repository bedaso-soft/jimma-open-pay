import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  AppInput,
  ChoiceChips,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';

import {
  ACTIVITY_FILTERS,
  groupByDay,
  isActivityFilter,
  matchesFilter,
  matchesSearch,
  type ActivityFilter,
} from './filters';
import { TransactionRow } from './transaction-row';
import { useActivity } from './use-activity';

export default function ActivityScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ filter?: string }>();
  const { state, refreshing, reload, refresh } = useActivity();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ActivityFilter>('all');

  // Other screens can open Activity already filtered, for example "pending".
  useEffect(() => {
    if (isActivityFilter(params.filter)) {
      setFilter(params.filter);
    }
  }, [params.filter]);

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false}>
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false}>
        <ErrorState
          title={t('home.errorTitle')}
          description={t('activity.loadError')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const all = state.transactions;
  const visible = all.filter(
    (tx) => matchesFilter(tx, filter) && matchesSearch(tx, query),
  );
  const groups = groupByDay(visible);
  const isFiltering = filter !== 'all' || query.trim() !== '';

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={refresh}>
      <ThemedText type="title">{t('activity.title')}</ThemedText>

      <TestBanner />

      <AppInput
        label={t('activity.searchLabel')}
        placeholder={t('activity.searchPlaceholder')}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
      />

      <ChoiceChips
        options={ACTIVITY_FILTERS.map((value) => ({
          value,
          label: t(`activity.filter.${value}`),
        }))}
        value={filter}
        onChange={setFilter}
      />

      {all.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="receipt-outline"
            title={t('activity.emptyTitle')}
            description={t('activity.emptyBody')}
          />
        </AppCard>
      ) : visible.length === 0 ? (
        <AppCard>
          <EmptyState
            icon="search-outline"
            title={t('activity.noResultsTitle')}
            description={t('activity.noResultsBody')}
            actionLabel={isFiltering ? t('activity.clearFilters') : undefined}
            onAction={() => {
              setQuery('');
              setFilter('all');
            }}
          />
        </AppCard>
      ) : (
        groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {t(`activity.group.${group.key}`)}
            </ThemedText>
            <AppCard padded={false}>
              {group.items.map((transaction, index) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  showDivider={index < group.items.length - 1}
                  onPress={() =>
                    router.push({
                      pathname: '/transaction/[id]',
                      params: { id: transaction.id },
                    })
                  }
                />
              ))}
            </AppCard>
          </View>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.two,
  },
});
