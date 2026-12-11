import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  ChoiceChips,
  CurrencyText,
  ProgressBar,
  SectionHeader,
  StatusBadge,
  TestBadge,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { formatMoney } from '@/lib/money';
import type { CareFundDetail } from '@/types/domain';

import { ContributionRow } from './contribution-row';
import type { useCollection } from './use-collection';

type Controller = ReturnType<typeof useCollection>;

// Simulated contributors used by the test tools.
const SAMPLE_CONTRIBUTORS = [
  { name: 'Hana M.', phone: '0911000001' },
  { name: 'Dawit K.', phone: '0911000002' },
  { name: 'Meron A.', phone: '0911000003' },
  { name: 'Samuel B.', phone: '0911000004' },
];
const SAMPLE_AMOUNTS = [10000, 25000, 50000, 100000];
const MAX_LISTED = 20;

export type CareFundViewProps = {
  detail: CareFundDetail;
  ctrl: Controller;
};

export function CareFundView({ detail, ctrl }: CareFundViewProps) {
  const { t } = useTranslation();
  const { summary, contributions, canManage, collection } = detail;
  const [amount, setAmount] = useState<number>(25000);

  const sample = SAMPLE_CONTRIBUTORS[contributions.length % SAMPLE_CONTRIBUTORS.length]!;
  const pending = contributions.filter((c) => c.status === 'pending');
  const oldestPending = pending[pending.length - 1];

  function simulate(outcome: 'confirmed' | 'pending' | 'failed') {
    void ctrl.simulate({
      name: sample.name,
      phone: sample.phone,
      amountMinor: amount,
      outcome,
    });
  }

  return (
    <>
      <AppCard style={styles.progressCard}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('collections.careFund.confirmedSoFar')}
        </ThemedText>
        <CurrencyText type="amount" amountMinor={summary.confirmedMinor} />

        {summary.targetMinor !== null && summary.progressPercent !== null ? (
          <>
            <ProgressBar
              percent={summary.progressPercent}
              label={t('collections.careFund.percentOfGoal', {
                percent: summary.progressPercent,
              })}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {t('collections.careFund.percentOfGoal', {
                percent: summary.progressPercent,
              })}
              {' · '}
              {t('collections.careFund.goal', { target: formatMoney(summary.targetMinor) })}
            </ThemedText>
            {summary.reached ? (
              <StatusBadge status="confirmed" label={t('collections.careFund.goalReached')} />
            ) : (
              <ThemedText type="smallBold">
                {t('collections.careFund.remaining', {
                  amount: formatMoney(summary.remainingMinor ?? 0),
                })}
              </ThemedText>
            )}
          </>
        ) : null}

        <ThemedText type="small" themeColor="textSecondary">
          {t('collections.careFund.contributors', { count: summary.contributorCount })}
        </ThemedText>

        {/* Pending and failed money is always shown apart and never added in. */}
        {summary.pendingCount > 0 ? (
          <ThemedText type="small" themeColor="warningText">
            {t('collections.careFund.pendingNote', {
              amount: formatMoney(summary.pendingMinor),
              count: summary.pendingCount,
            })}
          </ThemedText>
        ) : null}
        {summary.failedCount > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.careFund.failedNote', { count: summary.failedCount })}
          </ThemedText>
        ) : null}
      </AppCard>

      <View style={styles.section}>
        <SectionHeader title={t('collections.careFund.contributions')} />
        {contributions.length === 0 ? (
          <ThemedText themeColor="textSecondary">
            {t('collections.careFund.noContributions')}
          </ThemedText>
        ) : (
          <AppCard padded={false}>
            {contributions.slice(0, MAX_LISTED).map((contribution, index, list) => (
              <ContributionRow
                key={contribution.id}
                contribution={contribution}
                showDivider={index < list.length - 1}
              />
            ))}
          </AppCard>
        )}
      </View>

      {canManage && collection.isTest ? (
        <AppCard style={styles.testCard}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{t('collections.test.title')}</ThemedText>
            <TestBadge />
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {t('collections.test.body')}
          </ThemedText>
          <ThemedText type="small">
            {t('collections.test.who')}: {sample.name}
          </ThemedText>
          <ChoiceChips
            label={t('collections.test.amount')}
            options={SAMPLE_AMOUNTS.map((value) => ({ value, label: formatMoney(value) }))}
            value={amount}
            onChange={setAmount}
          />
          <AppButton
            title={t('collections.test.simulatePaid')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() => simulate('confirmed')}
          />
          <AppButton
            title={t('collections.test.simulatePending')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() => simulate('pending')}
          />
          <AppButton
            title={t('collections.test.simulateFailed')}
            variant="secondary"
            disabled={ctrl.busy}
            onPress={() => simulate('failed')}
          />
          {oldestPending ? (
            <>
              <AppButton
                title={t('collections.test.settlePending')}
                disabled={ctrl.busy}
                onPress={() => void ctrl.resolve(oldestPending.id, 'confirmed')}
              />
              <AppButton
                title={t('collections.test.failPending')}
                variant="danger"
                disabled={ctrl.busy}
                onPress={() => void ctrl.resolve(oldestPending.id, 'failed')}
              />
            </>
          ) : null}
        </AppCard>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  progressCard: {
    gap: Spacing.two,
  },
  section: {
    gap: Spacing.three,
  },
  testCard: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
