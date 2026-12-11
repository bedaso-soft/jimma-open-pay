import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppCard, IconCircle, ProgressBar, TestBadge } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import type { CollectionListItem } from '@/types/domain';

export type CollectionCardProps = {
  item: CollectionListItem;
  onPress: () => void;
};

export function CollectionCard({ item, onPress }: CollectionCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { collection, careFund, iqub } = item;

  let summary: string;
  let percent: number | null = null;

  if (careFund) {
    percent = careFund.progressPercent;
    summary =
      careFund.targetMinor !== null
        ? t('collections.cardCareFund', {
            amount: formatMoney(careFund.confirmedMinor),
            target: formatMoney(careFund.targetMinor),
            percent: careFund.progressPercent ?? 0,
          })
        : t('collections.cardCareFundNoTarget', {
            amount: formatMoney(careFund.confirmedMinor),
          });
  } else if (iqub && iqub.cycle !== null) {
    summary = t('collections.cardIqub', {
      cycle: iqub.cycle,
      count: iqub.cycleCount,
      paid: iqub.paidCount,
      members: iqub.memberCount,
    });
  } else {
    summary = t('collections.cardIqubEmpty');
  }

  return (
    <AppCard
      onPress={onPress}
      accessibilityLabel={`${collection.name}, ${summary}`}
      style={styles.card}
    >
      <View style={styles.header}>
        <IconCircle
          name={collection.kind === 'care_fund' ? 'heart-outline' : 'people-outline'}
          size={44}
        />
        <View style={styles.titles}>
          <View style={styles.titleRow}>
            <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
              {collection.name}
            </ThemedText>
            {collection.isTest ? <TestBadge /> : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t(`collections.kind.${collection.kind}`)}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.muted} />
      </View>

      {percent !== null ? (
        <ProgressBar percent={percent} label={`${percent}%`} />
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {summary}
      </ThemedText>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three - Spacing.one,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  titles: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flexShrink: 1,
  },
});
