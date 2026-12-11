import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppCard,
  AppHeader,
  IconCircle,
  ListRow,
  ScreenContainer,
} from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/session/session-context';

export default function WorkspacesScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { info, workspace, switchWorkspace } = useSession();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function choose(workspaceId: string) {
    if (workspaceId === workspace.id) {
      router.back();
      return;
    }
    setBusyId(workspaceId);
    setFailed(false);
    try {
      await switchWorkspace(workspaceId);
      // Leave the stack and land on Home, which reloads for the new workspace.
      router.dismissAll();
      router.navigate('/');
    } catch {
      setFailed(true);
      setBusyId(null);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('workspaces.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <ThemedText themeColor="textSecondary">{t('workspaces.hint')}</ThemedText>

      {failed ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t('workspaces.switchError')}
        </ThemedText>
      ) : null}

      <AppCard padded={false}>
        {info.workspaces.map((item, index) => {
          const isCurrent = item.id === workspace.id;
          return (
            <ListRow
              key={item.id}
              showDivider={index < info.workspaces.length - 1}
              onPress={busyId === null ? () => void choose(item.id) : undefined}
              accessibilityLabel={`${item.name}, ${t(`roles.${item.role}`)}`}
              leading={
                <IconCircle
                  name={item.kind === 'personal' ? 'person-outline' : 'storefront-outline'}
                  size={44}
                />
              }
              title={item.name}
              subtitle={`${t(`workspaces.kind.${item.kind}`)} · ${t(`roles.${item.role}`)}`}
              trailing={
                busyId === item.id ? (
                  <ActivityIndicator color={theme.primary} />
                ) : (
                  <Ionicons
                    name={isCurrent ? 'radio-button-on' : 'radio-button-off'}
                    size={24}
                    color={isCurrent ? theme.primary : theme.muted}
                  />
                )
              }
            />
          );
        })}
      </AppCard>
    </ScreenContainer>
  );
}
