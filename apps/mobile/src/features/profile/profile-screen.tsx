import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  ChoiceChips,
  ConfirmationDialog,
  IconCircle,
  ListRow,
  ScreenContainer,
  SectionHeader,
  TestBadge,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { setAppLanguage, type AppLanguage } from '@/i18n';
import type { ThemePreference } from '@/lib/preferences-schema';
import { formatPhone } from '@/lib/phone';
import { updatePreferences, usePreferences } from '@/preferences/preferences';
import { useAuth, useSession } from '@/session/session-context';

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];
const LANGUAGES: { value: AppLanguage; label: string }[] = [
  // Language names are shown in their own language so anyone can find theirs.
  { value: 'en', label: 'English' },
  { value: 'om', label: 'Afaan Oromoo' },
];

export default function ProfileScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { info, workspace, capabilities } = useSession();
  const prefs = usePreferences();
  const { signOut } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const language: AppLanguage = i18n.language === 'om' ? 'om' : 'en';
  const initial = info.user.fullName.trim().charAt(0).toUpperCase();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  const notificationRows = [
    { key: 'paymentConfirmed', label: t('profile.notify.paymentConfirmed') },
    { key: 'needsAttention', label: t('profile.notify.needsAttention') },
    { key: 'dailySummary', label: t('profile.notify.dailySummary') },
  ] as const;

  return (
    <ScreenContainer>
      <ThemedText type="title">{t('profile.title')}</ThemedText>

      <AppCard style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: theme.primaryLight }]}>
          <ThemedText type="title" themeColor="primary">
            {initial}
          </ThemedText>
        </View>
        <ThemedText type="subtitle">{info.user.fullName}</ThemedText>
        <ThemedText themeColor="textSecondary">{formatPhone(info.user.phone)}</ThemedText>
        <View style={[styles.chip, { backgroundColor: theme.primaryLight }]}>
          <ThemedText type="smallBold" themeColor="primary">
            {workspace.name} · {t(`roles.${workspace.role}`)}
          </ThemedText>
        </View>
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('profile.workspace')} />
        <AppCard padded={false}>
          <ListRow
            showDivider
            onPress={() => router.push('/workspaces')}
            accessibilityLabel={t('profile.switchWorkspace')}
            leading={<IconCircle name="swap-horizontal-outline" size={40} />}
            title={t('profile.switchWorkspace')}
            subtitle={`${workspace.name} · ${t(`workspaces.kind.${workspace.kind}`)}`}
            trailing={<Ionicons name="chevron-forward" size={20} color={theme.muted} />}
          />
          <ListRow
            onPress={() => router.push('/team')}
            accessibilityLabel={t('profile.team')}
            leading={<IconCircle name="people-outline" size={40} />}
            title={t('profile.team')}
            subtitle={
              capabilities.manageTeam ? t('profile.teamManage') : t('profile.teamView')
            }
            trailing={<Ionicons name="chevron-forward" size={20} color={theme.muted} />}
          />
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.preferences')} />
        <AppCard style={styles.preferences}>
          <ChoiceChips
            label={t('profile.language')}
            options={LANGUAGES}
            value={language}
            onChange={(value) => void setAppLanguage(value)}
          />
          <ChoiceChips
            label={t('profile.theme')}
            options={THEMES.map((value) => ({
              value,
              label: t(`profile.themeOptions.${value}`),
            }))}
            value={prefs.theme}
            onChange={(value) => void updatePreferences({ theme: value })}
          />
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.notifications')} />
        <AppCard padded={false}>
          {notificationRows.map((row, index) => (
            <ListRow
              key={row.key}
              showDivider={index < notificationRows.length - 1}
              title={row.label}
              trailing={
                <Switch
                  value={prefs.notifications[row.key]}
                  onValueChange={(value) =>
                    void updatePreferences({ notifications: { [row.key]: value } })
                  }
                  trackColor={{ false: theme.border, true: theme.primary }}
                  thumbColor={theme.backgroundElement}
                  accessibilityLabel={row.label}
                />
              }
            />
          ))}
        </AppCard>
        <ThemedText type="small" themeColor="textSecondary">
          {t('profile.notifyNote')}
        </ThemedText>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.security')} />
        <AppCard padded={false}>
          <ListRow
            showDivider
            onPress={() => router.push('/change-password')}
            accessibilityLabel={t('profile.changePassword')}
            leading={<IconCircle name="lock-closed-outline" size={40} />}
            title={t('profile.changePassword')}
            trailing={<Ionicons name="chevron-forward" size={20} color={theme.muted} />}
          />
          <ListRow
            leading={<IconCircle name="phone-portrait-outline" size={40} />}
            title={t('profile.activeSessions')}
            trailing={
              <View style={[styles.soon, { borderColor: theme.border }]}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('common.comingSoon')}
                </ThemedText>
              </View>
            }
          />
        </AppCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.about')} />
        <AppCard style={styles.about}>
          <View style={styles.aboutRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('profile.version')}
            </ThemedText>
            <ThemedText type="smallBold">{version}</ThemedText>
          </View>
          <View style={styles.aboutRow}>
            <ThemedText type="small" themeColor="textSecondary">
              {t('profile.dataMode')}
            </ThemedText>
            <View style={styles.aboutValue}>
              <ThemedText type="smallBold">{t('profile.dataModeValue')}</ThemedText>
              <TestBadge />
            </View>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('profile.aboutBody')}
          </ThemedText>
        </AppCard>
      </View>

      <AppButton
        title={t('auth.logout.button')}
        icon="log-out-outline"
        variant="danger"
        onPress={() => setConfirmLogout(true)}
      />

      <ConfirmationDialog
        visible={confirmLogout}
        title={t('auth.logout.confirmTitle')}
        message={t('auth.logout.confirmBody')}
        confirmLabel={t('auth.logout.confirm')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={loggingOut}
        onConfirm={async () => {
          setLoggingOut(true);
          // The navigator returns to the sign-in screens once this finishes.
          await signOut();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  identity: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
  },
  section: {
    gap: Spacing.three,
  },
  preferences: {
    gap: Spacing.four,
  },
  soon: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  about: {
    gap: Spacing.three,
  },
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.three,
  },
  aboutValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
