import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  IconCircle,
  ListRow,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/session/session-context';

type IconName = ComponentProps<typeof Ionicons>['name'];

type HubItem = {
  key: 'pay' | 'receive' | 'request' | 'collections' | 'providers';
  icon: IconName;
  /** Items without a route are built in later steps and show a "Soon" pill. */
  route?: Href;
};

const ITEMS: HubItem[] = [
  { key: 'pay', icon: 'scan-outline', route: '/pay' },
  { key: 'receive', icon: 'qr-code-outline', route: '/receive' },
  { key: 'request', icon: 'document-text-outline', route: '/receive/new' },
  { key: 'collections', icon: 'people-outline', route: '/collections' },
  { key: 'providers', icon: 'card-outline', route: '/providers' },
];

export default function PaymentsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { capabilities } = useSession();

  // Entries the person's role cannot use are not shown at all.
  const items = ITEMS.filter(
    (item) =>
      (item.key !== 'request' || capabilities.createRequests) &&
      (item.key !== 'collections' || capabilities.viewCollections),
  );

  return (
    <ScreenContainer>
      <View style={styles.heading}>
        <ThemedText type="title">{t('payments.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('payments.subtitle')}</ThemedText>
      </View>

      <TestBanner />

      <AppCard padded={false}>
        {items.map((item, index) => {
          const route = item.route;

          return (
            <ListRow
              key={item.key}
              showDivider={index < items.length - 1}
              leading={<IconCircle name={item.icon} size={44} />}
              title={t(`payments.${item.key}`)}
              subtitle={t(`payments.${item.key}Body`)}
              onPress={route ? () => router.push(route) : undefined}
              accessibilityLabel={t(`payments.${item.key}`)}
              trailing={
                route ? (
                  <Ionicons name="chevron-forward" size={20} color={theme.muted} />
                ) : (
                  <View
                    style={[styles.soon, { borderColor: theme.border }]}
                  >
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('common.comingSoon')}
                    </ThemedText>
                  </View>
                )
              }
            />
          );
        })}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: {
    gap: Spacing.one,
  },
  soon: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
});
