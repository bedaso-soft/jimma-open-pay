import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppButton, ListRow, StatusBadge } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatPhone } from '@/lib/phone';
import type { MemberCycleRow } from '@/types/domain';

export type MemberPickerDialogProps = {
  visible: boolean;
  title: string;
  message: string;
  cancelLabel: string;
  members: MemberCycleRow[];
  onPick: (contributorId: string) => void;
  onCancel: () => void;
};

/** Pick one member. Members who already paid or have a payment pending are disabled. */
export function MemberPickerDialog({
  visible,
  title,
  message,
  cancelLabel,
  members,
  onPick,
  onCancel,
}: MemberPickerDialogProps) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable style={styles.overlay} onPress={onCancel} accessibilityLabel={cancelLabel}>
        <Pressable
          accessibilityViewIsModal
          style={[
            styles.card,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}
        >
          <ThemedText type="subtitle">{title}</ThemedText>
          <ThemedText themeColor="textSecondary">{message}</ThemedText>

          <ScrollView style={styles.list}>
            {members.map((row, index) => {
              const blocked = row.status === 'paid' || row.status === 'pending';
              return (
                <View key={row.contributor.id} style={blocked ? styles.blocked : undefined}>
                  <ListRow
                    showDivider={index < members.length - 1}
                    onPress={blocked ? undefined : () => onPick(row.contributor.id)}
                    accessibilityLabel={row.contributor.name}
                    title={row.contributor.name}
                    subtitle={formatPhone(row.contributor.phone)}
                    trailing={
                      <StatusBadge
                        status={row.status === 'paid' ? 'confirmed' : row.status}
                        size="sm"
                      />
                    }
                  />
                </View>
              );
            })}
          </ScrollView>

          <AppButton title={cancelLabel} variant="ghost" onPress={onCancel} />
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
    maxHeight: '80%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  list: {
    flexGrow: 0,
  },
  blocked: {
    opacity: 0.45,
  },
});
