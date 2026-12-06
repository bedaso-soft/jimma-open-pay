import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppCard, SectionHeader } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import type { DailyTotal } from '@/types/domain';

const MAX_BAR_HEIGHT = 96;
const MIN_BAR_HEIGHT = 4;

export type WeeklyOverviewProps = {
  totals: DailyTotal[];
};

/** Seven simple bars drawn with plain Views, so no chart library is needed. */
export function WeeklyOverview({ totals }: WeeklyOverviewProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  // Integer math only. The tallest day gets the full bar height.
  const max = Math.max(1, ...totals.map((day) => day.confirmedMinor));

  return (
    <View style={{ gap: Spacing.three }}>
      <SectionHeader title={t('home.lastSevenDays')} />

      <AppCard style={{ gap: Spacing.three }}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('home.lastSevenDaysHint')}
        </ThemedText>

        <View style={styles.bars}>
          {totals.map((day, index) => {
            const date = new Date(day.dateISO);
            const isToday = index === totals.length - 1;
            const height = Math.max(
              MIN_BAR_HEIGHT,
              Math.round((day.confirmedMinor / max) * MAX_BAR_HEIGHT),
            );
            const label = t(`weekdays.${date.getDay()}`);

            return (
              <View
                key={day.dateISO}
                style={styles.column}
                accessible
                accessibilityLabel={`${label}: ${formatMoney(day.confirmedMinor)}`}
              >
                <View style={styles.barArea}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height,
                        backgroundColor: isToday ? theme.primary : `${theme.primary}66`,
                      },
                    ]}
                  />
                </View>
                <ThemedText
                  type="small"
                  themeColor={isToday ? 'text' : 'textSecondary'}
                  style={isToday ? styles.todayLabel : undefined}
                >
                  {label}
                </ThemedText>
              </View>
            );
          })}
        </View>
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
  },
  barArea: {
    height: MAX_BAR_HEIGHT,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  bar: {
    width: '70%',
    borderRadius: Radius.sm,
  },
  todayLabel: {
    fontWeight: '700',
  },
});
