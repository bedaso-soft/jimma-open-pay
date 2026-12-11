import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppInput,
  ChoiceChips,
  ConfirmationDialog,
  CurrencyText,
  IconCircle,
  ListRow,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import { formatPhone } from '@/lib/phone';
import { formatDate } from '@/lib/time';
import type {
  BadgeStatus,
} from '@/components/ui';
import type { Contribution, IqubDetail, MemberCycleStatus } from '@/types/domain';

import { ContributionRow } from './contribution-row';
import { MemberPickerDialog } from './member-picker-dialog';
import type { useCollection } from './use-collection';

type Controller = ReturnType<typeof useCollection>;

const UNKNOWN_PAYER = { name: 'Unknown payer', phone: '0922000099' };

function memberBadge(
  status: MemberCycleStatus,
  paidLabel: string,
): { status: BadgeStatus; label?: string } {
  return status === 'paid' ? { status: 'confirmed', label: paidLabel } : { status };
}

export type IqubViewProps = {
  detail: IqubDetail;
  ctrl: Controller;
};

export function IqubView({ detail, ctrl }: IqubViewProps) {
  const { t } = useTranslation();
  const { collection, cycle, members, cycles, unassigned, canManage } = detail;
  const perMember = collection.contributionMinor ?? 0;

  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [assigning, setAssigning] = useState<Contribution | null>(null);
  const [payoutCycle, setPayoutCycle] = useState<number | null>(null);
  const [testMemberId, setTestMemberId] = useState<string | null>(null);

  const paidLabel = t('collections.status.paid');
  const testMember =
    members.find((m) => m.contributor.id === testMemberId) ?? members[0] ?? null;

  async function handleAddMember() {
    const ok = await ctrl.addMember(memberName, memberPhone);
    if (ok) {
      setMemberName('');
      setMemberPhone('');
    }
  }

  async function handleAssign(contributorId: string) {
    const target = assigning;
    setAssigning(null);
    if (target) {
      await ctrl.assign(target.id, contributorId);
    }
  }

  async function handlePayout() {
    const target = payoutCycle;
    setPayoutCycle(null);
    if (target !== null) {
      await ctrl.recordPayout(target);
    }
  }

  const percent =
    cycle && cycle.expectedMinor > 0
      ? Math.min(100, Math.floor((cycle.collectedMinor * 100) / cycle.expectedMinor))
      : 0;

  const counts: { key: BadgeStatus; label?: string; value: number }[] = cycle
    ? [
        { key: 'confirmed', label: paidLabel, value: cycle.paidCount },
        { key: 'pending', value: cycle.pendingCount },
        { key: 'late', value: cycle.lateCount },
        { key: 'failed', value: cycle.failedCount },
        { key: 'due', value: cycle.dueCount },
      ]
    : [];

  return (
    <>
      {cycle ? (
        <AppCard style={styles.cycleCard}>
          <ThemedText type="subtitle">
            {t('collections.iqub.cycleTitle', {
              cycle: cycle.cycle,
              count: detail.cycleCount,
            })}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.iqub.due', { date: formatDate(cycle.dueDate) })}
            {cycle.recipientName
              ? ` · ${t('collections.iqub.potGoesTo', { name: cycle.recipientName })}`
              : ''}
          </ThemedText>

          <CurrencyText type="amount" amountMinor={cycle.collectedMinor} />
          <ProgressBar
            percent={percent}
            label={t('collections.iqub.collected', {
              collected: formatMoney(cycle.collectedMinor),
              expected: formatMoney(cycle.expectedMinor),
            })}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.iqub.collected', {
              collected: formatMoney(cycle.collectedMinor),
              expected: formatMoney(cycle.expectedMinor),
            })}
          </ThemedText>

          <View style={styles.badges}>
            {counts
              .filter((entry) => entry.value > 0)
              .map((entry) => (
                <StatusBadge
                  key={entry.key}
                  status={entry.key}
                  label={`${entry.label ?? t(`status.${entry.key}`)}: ${entry.value}`}
                  size="sm"
                />
              ))}
          </View>
        </AppCard>
      ) : (
        <AppCard style={styles.cycleCard}>
          <ThemedText type="subtitle">{t('collections.iqub.noMembersTitle')}</ThemedText>
          <ThemedText themeColor="textSecondary">
            {t('collections.iqub.noMembersBody', { amount: formatMoney(perMember) })}
          </ThemedText>
        </AppCard>
      )}

      {ctrl.errorCode ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t(`collections.errors.${ctrl.errorCode}`, {
            defaultValue: t('collections.errors.failed'),
          })}
        </ThemedText>
      ) : null}

      {members.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.members')} />
          <AppCard padded={false}>
            {members.map((row, index) => {
              const badge = memberBadge(row.status, paidLabel);
              return (
                <ListRow
                  key={row.contributor.id}
                  showDivider={index < members.length - 1}
                  leading={<IconCircle name="person-outline" size={40} />}
                  title={row.contributor.name}
                  subtitle={formatPhone(row.contributor.phone)}
                  trailing={<StatusBadge status={badge.status} label={badge.label} size="sm" />}
                />
              );
            })}
          </AppCard>
        </View>
      ) : null}

      {canManage ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.addMember')} />
          <AppCard style={styles.form}>
            <AppInput
              label={t('collections.iqub.memberName')}
              value={memberName}
              onChangeText={setMemberName}
            />
            <AppInput
              label={t('collections.iqub.memberPhone')}
              placeholder="09XXXXXXXX"
              keyboardType="phone-pad"
              value={memberPhone}
              onChangeText={setMemberPhone}
              helperText={t('collections.iqub.memberPhoneHint')}
            />
            <AppButton
              title={t('collections.iqub.add')}
              loading={ctrl.busy}
              disabled={memberName.trim() === '' || memberPhone.trim() === ''}
              onPress={handleAddMember}
            />
          </AppCard>
        </View>
      ) : null}

      {unassigned.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.unassigned')} />
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.iqub.unassignedBody')}
          </ThemedText>
          <AppCard padded={false}>
            {unassigned.map((contribution, index) => (
              <ContributionRow
                key={contribution.id}
                contribution={contribution}
                showDivider={index < unassigned.length - 1}
                action={
                  canManage && members.length > 0 ? (
                    <AppButton
                      title={t('collections.iqub.assign')}
                      variant="secondary"
                      fullWidth={false}
                      disabled={ctrl.busy}
                      onPress={() => setAssigning(contribution)}
                    />
                  ) : undefined
                }
              />
            ))}
          </AppCard>
        </View>
      ) : null}

      {cycles.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={t('collections.iqub.cycles')} />
          <AppCard padded={false}>
            {cycles.map((entry, index) => (
              <ListRow
                key={entry.cycle}
                showDivider={index < cycles.length - 1}
                title={t('collections.iqub.cycleRow', { cycle: entry.cycle })}
                subtitle={`${formatDate(entry.dueDate)} · ${t('collections.iqub.paidOf', {
                  paid: entry.paidCount,
                  total: entry.memberCount,
                })}`}
                trailing={
                  <>
                    <CurrencyText
                      type="smallBold"
                      amountMinor={entry.collectedMinor}
                    />
                    {entry.payoutRecordedAt ? (
                      <ThemedText type="small" themeColor="successText">
                        {t('collections.iqub.payoutRecorded')}
                      </ThemedText>
                    ) : canManage ? (
                      <AppButton
                        title={t('collections.iqub.recordPayout')}
                        variant="secondary"
                        fullWidth={false}
                        disabled={ctrl.busy}
                        onPress={() => setPayoutCycle(entry.cycle)}
                      />
                    ) : null}
                  </>
                }
              />
            ))}
          </AppCard>
        </View>
      ) : null}

      {canManage && collection.isTest && members.length > 0 && testMember ? (
        <AppCard style={styles.form}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{t('collections.test.title')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.test.body')}
          </ThemedText>
          <ChoiceChips
            label={t('collections.test.who')}
            options={members.map((m) => ({ value: m.contributor.id, label: m.contributor.name }))}
            value={testMember.contributor.id}
            onChange={setTestMemberId}
          />
          <AppButton
            title={t('collections.test.simulatePaid')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({ contributorId: testMember.contributor.id, outcome: 'confirmed' })
            }
          />
          <AppButton
            title={t('collections.test.simulatePending')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({ contributorId: testMember.contributor.id, outcome: 'pending' })
            }
          />
          <AppButton
            title={t('collections.test.simulateFailed')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({ contributorId: testMember.contributor.id, outcome: 'failed' })
            }
          />
          {testMember.pendingContributionId ? (
            <>
              <AppButton
                title={t('collections.test.settlePending')}
                disabled={ctrl.busy}
                onPress={() =>
                  void ctrl.resolve(testMember.pendingContributionId as string, 'confirmed')
                }
              />
              <AppButton
                title={t('collections.test.failPending')}
                variant="danger"
                disabled={ctrl.busy}
                onPress={() =>
                  void ctrl.resolve(testMember.pendingContributionId as string, 'failed')
                }
              />
            </>
          ) : null}
          <AppButton
            title={t('collections.test.unknownPayer')}
            variant="ghost"
            disabled={ctrl.busy}
            onPress={() =>
              void ctrl.simulate({
                name: UNKNOWN_PAYER.name,
                phone: UNKNOWN_PAYER.phone,
                outcome: 'confirmed',
              })
            }
          />
        </AppCard>
      ) : null}

      <MemberPickerDialog
        visible={assigning !== null}
        title={t('collections.iqub.assignTitle')}
        message={t('collections.iqub.assignBody')}
        cancelLabel={t('common.cancel')}
        members={members}
        onPick={handleAssign}
        onCancel={() => setAssigning(null)}
      />

      <ConfirmationDialog
        visible={payoutCycle !== null}
        title={t('collections.iqub.payoutTitle', { cycle: payoutCycle ?? 0 })}
        message={t('collections.iqub.payoutBody')}
        confirmLabel={t('collections.iqub.payoutConfirm')}
        cancelLabel={t('common.cancel')}
        loading={ctrl.busy}
        onConfirm={handlePayout}
        onCancel={() => setPayoutCycle(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  cycleCard: {
    gap: Spacing.two,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.three,
  },
  form: {
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
