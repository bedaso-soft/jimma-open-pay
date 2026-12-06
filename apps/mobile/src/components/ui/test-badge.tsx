import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Small pill that marks a single simulated item (transaction, provider). */
export function TestBadge() {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.badge, { backgroundColor: `${theme.test}26` }]}>
      <ThemedText
        themeColor="testText"
        style={styles.badgeText}
        accessibilityLabel={t('test.badge')}
      >
        {t('test.badge')}
      </ThemedText>
    </View>
  );
}

/** Full-width strip shown on screens that display simulated data. */
export function TestBanner() {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <View
      style={[styles.banner, { backgroundColor: `${theme.test}1F` }]}
      accessibilityRole="alert"
    >
      <Ionicons name="flask-outline" size={18} color={theme.test} />
      <ThemedText type="small" themeColor="testText" style={styles.bannerText}>
        {t('test.banner')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.two - Spacing.half,
    paddingVertical: Spacing.half,
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  bannerText: {
    flex: 1,
    fontWeight: '600',
  },
});
