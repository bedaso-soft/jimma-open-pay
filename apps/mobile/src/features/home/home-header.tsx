import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type HomeHeaderProps = {
  name: string;
  workspaceName: string;
  workspaceKind: 'personal' | 'business';
  unreadCount: number;
  onPressNotifications?: () => void;
};

export function HomeHeader({
  name,
  workspaceName,
  workspaceKind,
  unreadCount,
  onPressNotifications,
}: HomeHeaderProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const initial = name.trim().charAt(0).toUpperCase();

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <View style={[styles.avatar, { backgroundColor: theme.primaryLight }]}>
          <ThemedText type="subtitle" themeColor="primary">
            {initial}
          </ThemedText>
        </View>

        <View style={styles.greeting}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('home.greeting')}
          </ThemedText>
          <ThemedText type="subtitle" numberOfLines={1}>
            {name}
          </ThemedText>
        </View>

        <Pressable
          onPress={onPressNotifications}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('home.notifications')}
          style={[
            styles.bell,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <Ionicons name="notifications-outline" size={22} color={theme.text} />
          {unreadCount > 0 ? (
            <View
              style={[
                styles.dot,
                { backgroundColor: theme.danger, borderColor: theme.backgroundElement },
              ]}
            />
          ) : null}
        </Pressable>
      </View>

      <View
        style={[styles.chip, { backgroundColor: theme.primaryLight }]}
        accessible
        accessibilityLabel={workspaceName}
      >
        <Ionicons
          name={workspaceKind === 'personal' ? 'person-outline' : 'storefront-outline'}
          size={16}
          color={theme.primary}
        />
        <ThemedText type="smallBold" themeColor="primary" numberOfLines={1}>
          {workspaceName}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    flex: 1,
  },
  bell: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 10,
    height: 10,
    borderRadius: Radius.pill,
    borderWidth: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.two,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three - Spacing.one,
    paddingVertical: Spacing.one + Spacing.half,
  },
});
