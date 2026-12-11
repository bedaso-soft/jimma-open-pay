import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, ListRow } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { TeamMember, WorkspaceRole } from '@/types/domain';

export type RoleDialogProps = {
  /** The member being edited, or null to hide the dialog. */
  member: TeamMember | null;
  /** Roles the signed-in person may give. */
  roles: WorkspaceRole[];
  busy: boolean;
  onPick: (role: WorkspaceRole) => void;
  onRemove: () => void;
  onCancel: () => void;
};

export function RoleDialog({
  member,
  roles,
  busy,
  onPick,
  onRemove,
  onCancel,
}: RoleDialogProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <Modal
      visible={member !== null}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable
        style={styles.overlay}
        onPress={busy ? undefined : onCancel}
        accessibilityLabel={t('common.cancel')}
      >
        <Pressable
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <ThemedText type="subtitle">
            {t('team.changeRoleTitle', { name: member?.name ?? '' })}
          </ThemedText>

          <View>
            {roles.map((role, index) => {
              const selected = member?.role === role;
              return (
                <ListRow
                  key={role}
                  showDivider={index < roles.length - 1}
                  onPress={busy || selected ? undefined : () => onPick(role)}
                  accessibilityLabel={t(`roles.${role}`)}
                  title={t(`roles.${role}`)}
                  subtitle={t(`team.roleHint.${role}`)}
                  trailing={
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={24}
                      color={selected ? theme.primary : theme.muted}
                    />
                  }
                />
              );
            })}
          </View>

          <AppButton
            title={t('team.removeMember')}
            variant="danger"
            disabled={busy}
            onPress={onRemove}
          />
          <AppButton
            title={t('common.cancel')}
            variant="ghost"
            disabled={busy}
            onPress={onCancel}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
});
