import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  ChoiceChips,
  ConfirmationDialog,
  ErrorState,
  IconCircle,
  ListRow,
  LoadingIndicator,
  ScreenContainer,
  SectionHeader,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { canModifyMember } from '@/lib/permissions';
import { formatPhone } from '@/lib/phone';
import type { TeamMember, WorkspaceRole } from '@/types/domain';

import { RoleDialog } from './role-dialog';
import { useTeam } from './use-team';

export default function TeamScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const ctrl = useTeam();
  const { state } = ctrl;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole | null>(null);
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const header = (
    <AppHeader
      title={t('team.title')}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t(`team.errors.${state.code}`, { defaultValue: t('team.errors.failed') })}
          retryLabel={t('common.retry')}
          onRetry={ctrl.reload}
        />
      </ScreenContainer>
    );
  }

  const { members, myRole, canManage, assignableRoles } = state.overview;
  const roleForInvite: WorkspaceRole | null = inviteRole ?? assignableRoles[0] ?? null;

  async function handleInvite() {
    if (roleForInvite === null) {
      return;
    }
    const ok = await ctrl.invite(name, phone, roleForInvite);
    if (ok) {
      setName('');
      setPhone('');
    }
  }

  async function handlePick(role: WorkspaceRole) {
    const target = editing;
    if (target) {
      const ok = await ctrl.changeRole(target.id, role);
      if (ok) {
        setEditing(null);
      }
    }
  }

  async function handleRemove() {
    const target = editing;
    setConfirmRemove(false);
    if (target) {
      const ok = await ctrl.remove(target.id);
      if (ok) {
        setEditing(null);
      }
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <AppCard style={styles.summary}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('team.yourRole')}
        </ThemedText>
        <ThemedText type="subtitle">{t(`roles.${myRole}`)}</ThemedText>
        {!canManage ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('team.readOnly')}
          </ThemedText>
        ) : null}
      </AppCard>

      {ctrl.errorCode ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t(`team.errors.${ctrl.errorCode}`, { defaultValue: t('team.errors.failed') })}
        </ThemedText>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={t('team.members')} />
        <AppCard padded={false}>
          {members.map((member, index) => {
            const editable = canManage && canModifyMember(myRole, member.role) && !member.isYou;
            return (
              <ListRow
                key={member.id}
                showDivider={index < members.length - 1}
                onPress={editable ? () => setEditing(member) : undefined}
                accessibilityLabel={`${member.name}, ${t(`roles.${member.role}`)}`}
                leading={<IconCircle name="person-outline" size={40} />}
                title={member.isYou ? `${member.name} (${t('team.you')})` : member.name}
                subtitle={`${formatPhone(member.phone)}${
                  member.status === 'invited' ? ` · ${t('team.invited')}` : ''
                }`}
                trailing={
                  <ThemedText type="smallBold" themeColor="primary">
                    {t(`roles.${member.role}`)}
                  </ThemedText>
                }
              />
            );
          })}
        </AppCard>
        {canManage ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('team.tapToEdit')}
          </ThemedText>
        ) : null}
      </View>

      {canManage && roleForInvite !== null ? (
        <View style={styles.section}>
          <SectionHeader title={t('team.invite')} />
          <AppCard style={styles.form}>
            <AppInput
              label={t('team.name')}
              value={name}
              onChangeText={setName}
            />
            <AppInput
              label={t('team.phone')}
              placeholder="09XXXXXXXX"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
            <ChoiceChips
              label={t('team.role')}
              options={assignableRoles.map((role) => ({
                value: role,
                label: t(`roles.${role}`),
              }))}
              value={roleForInvite}
              onChange={setInviteRole}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {t(`team.roleHint.${roleForInvite}`)}
            </ThemedText>
            <AppButton
              title={t('team.send')}
              loading={ctrl.busy && !editing}
              disabled={name.trim() === '' || phone.trim() === ''}
              onPress={handleInvite}
            />
          </AppCard>
        </View>
      ) : null}

      <RoleDialog
        member={confirmRemove ? null : editing}
        roles={assignableRoles}
        busy={ctrl.busy}
        onPick={handlePick}
        onRemove={() => setConfirmRemove(true)}
        onCancel={() => setEditing(null)}
      />

      <ConfirmationDialog
        visible={confirmRemove}
        title={t('team.removeConfirmTitle', { name: editing?.name ?? '' })}
        message={t('team.removeConfirmBody')}
        confirmLabel={t('team.removeMember')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={ctrl.busy}
        onConfirm={handleRemove}
        onCancel={() => setConfirmRemove(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  summary: {
    gap: Spacing.one,
  },
  section: {
    gap: Spacing.three,
  },
  form: {
    gap: Spacing.three,
  },
});
