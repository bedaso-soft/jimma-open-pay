import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  ErrorState,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/session/session-context';

import { HomeHeader } from './home-header';
import { PaymentMethods } from './payment-methods';
import { QuickActions, type QuickActionKey } from './quick-actions';
import { RecentActivity } from './recent-activity';
import { SummaryCard } from './summary-card';
import { useHomeData } from './use-home-data';
import { WeeklyOverview } from './weekly-overview';

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { capabilities } = useSession();
  const { state, refreshing, reload, refresh } = useHomeData();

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
          description={t('home.errorBody')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { user, workspace, summary, recent, weekly, providers, unreadCount } =
    state.data;

  const QUICK_ROUTES: Record<QuickActionKey, Href> = {
    pay: '/pay',
    receive: '/receive',
    request: '/receive/new',
    collections: '/collections',
  };

  function handleQuickAction(key: QuickActionKey) {
    router.push(QUICK_ROUTES[key]);
  }

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={refresh}>
      <HomeHeader
        name={user.fullName}
        workspaceName={workspace.name}
        workspaceKind={workspace.kind}
        unreadCount={unreadCount}
      />

      <TestBanner />

      <SummaryCard summary={summary} />

      {summary.pendingCount > 0 ? (
        <AppCard
          onPress={() =>
            router.push({ pathname: '/activity', params: { filter: 'pending' } })
          }
          accessibilityLabel={t('home.needsAttention')}
          style={[styles.attention, { borderColor: theme.warning }]}
        >
          <View style={[styles.attentionIcon, { backgroundColor: `${theme.warning}26` }]}>
            <Ionicons name="alert-circle-outline" size={24} color={theme.warning} />
          </View>
          <View style={styles.attentionText}>
            <ThemedText type="smallBold">{t('home.needsAttention')}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('home.pendingBody', { value: summary.pendingCount })}
            </ThemedText>
          </View>
        </AppCard>
      ) : null}

      <View style={{ gap: Spacing.three }}>
        <SectionHeader title={t('home.quickActions')} />
        <QuickActions
          onPress={handleQuickAction}
          hidden={[
            ...(capabilities.createRequests ? [] : (['request'] as QuickActionKey[])),
            ...(capabilities.viewCollections ? [] : (['collections'] as QuickActionKey[])),
          ]}
        />
      </View>

      <RecentActivity
        transactions={recent}
        onSeeAll={() => router.push('/activity')}
        onOpenTransaction={(id) =>
          router.push({ pathname: '/transaction/[id]', params: { id } })
        }
      />

      <PaymentMethods providers={providers} />

      <WeeklyOverview totals={weekly} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  attention: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  attentionIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionText: {
    flex: 1,
    gap: Spacing.half,
  },
});
