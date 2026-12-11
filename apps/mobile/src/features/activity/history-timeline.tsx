import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDateTime } from '@/lib/time';
import type {
  TransactionHistoryEntry,
  TransactionHistoryKind,
} from '@/types/domain';

const TONE: Record<TransactionHistoryKind, ThemeColor> = {
  initiated: 'primary',
  pending: 'warning',
  confirmed: 'success',
  failed: 'danger',
  expired: 'muted',
  reversed: 'danger',
};

export type HistoryTimelineProps = {
  entries: TransactionHistoryEntry[];
};

/** A vertical list of what happened to a payment, oldest first. */
export function HistoryTimeline({ entries }: HistoryTimelineProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View>
      {entries.map((entry, index) => {
        const isLast = index === entries.length - 1;
        const reason = entry.pendingReason
          ? t(`activity.pendingReason.${entry.pendingReason}`)
          : null;

        return (
          <View
            key={`${entry.kind}-${entry.at}-${index}`}
            style={styles.row}
            accessible
            accessibilityLabel={`${t(`activity.historyKind.${entry.kind}`)}, ${formatDateTime(entry.at)}`}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: theme[TONE[entry.kind]] }]} />
              {!isLast ? (
                <View style={[styles.line, { backgroundColor: theme.border }]} />
              ) : null}
            </View>
            <View style={[styles.body, !isLast && styles.bodySpacing]}>
              <ThemedText type="smallBold">
                {t(`activity.historyKind.${entry.kind}`)}
              </ThemedText>
              {reason ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {reason}
                </ThemedText>
              ) : null}
              <ThemedText type="small" themeColor="textSecondary">
                {formatDateTime(entry.at)}
              </ThemedText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  rail: {
    alignItems: 'center',
    width: 14,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: Radius.pill,
    marginTop: Spacing.one + Spacing.half,
  },
  line: {
    flex: 1,
    width: 2,
    marginTop: Spacing.one,
  },
  body: {
    flex: 1,
    gap: Spacing.half,
  },
  bodySpacing: {
    paddingBottom: Spacing.three,
  },
});
