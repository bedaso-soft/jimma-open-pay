import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppHeader,
  AppInput,
  ChoiceChips,
  ScreenContainer,
  TestBanner,
} from '@/components/ui';
import {
  IQUB_START_OFFSET_DAYS,
  MAX_COLLECTION_DESCRIPTION_LENGTH,
  MAX_NAME_LENGTH,
  MAX_REQUEST_MINOR,
  MIN_NAME_LENGTH,
} from '@/lib/limits';
import { parseAmountToMinor } from '@/lib/money';
import { services } from '@/services';
import type { CollectionKind, IqubFrequency } from '@/types/domain';

const FREQUENCIES: IqubFrequency[] = ['weekly', 'biweekly', 'monthly'];

export default function NewCollectionScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [kind, setKind] = useState<CollectionKind>('care_fund');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState('');
  const [contribution, setContribution] = useState('');
  const [frequency, setFrequency] = useState<IqubFrequency>('monthly');
  const [startInDays, setStartInDays] = useState<number>(0);

  const [nameError, setNameError] = useState<string | undefined>();
  const [amountError, setAmountError] = useState<string | undefined>();
  const [submitError, setSubmitError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  function amountProblem(minor: number | null): string | undefined {
    if (minor === null || minor <= 0 || minor > MAX_REQUEST_MINOR) {
      return t('collections.errors.invalid_amount');
    }
    return undefined;
  }

  async function handleCreate() {
    setSubmitError(undefined);

    const trimmed = name.trim();
    const nameIssue =
      trimmed.length < MIN_NAME_LENGTH || trimmed.length > MAX_NAME_LENGTH
        ? t('collections.errors.invalid_name')
        : undefined;
    setNameError(nameIssue);

    let issue: string | undefined;
    let targetMinor: number | null = null;
    let contributionMinor = 0;

    if (kind === 'care_fund') {
      if (target.trim() !== '') {
        targetMinor = parseAmountToMinor(target);
        issue = amountProblem(targetMinor);
      }
    } else {
      const minor = parseAmountToMinor(contribution);
      issue = amountProblem(minor);
      contributionMinor = minor ?? 0;
    }
    setAmountError(issue);

    if (nameIssue || issue) {
      return;
    }

    setSubmitting(true);
    try {
      const created =
        kind === 'care_fund'
          ? await services.collections.createCareFund({
              name,
              description,
              targetMinor,
            })
          : await services.collections.createIqub({
              name,
              description,
              contributionMinor,
              frequency,
              startInDays,
            });
      router.replace({ pathname: '/collections/[id]', params: { id: created.id } });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'failed';
      setSubmitError(
        t(`collections.errors.${code}`, { defaultValue: t('collections.errors.failed') }),
      );
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('collections.create.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <TestBanner />

      <ChoiceChips
        options={(['care_fund', 'iqub'] as const).map((value) => ({
          value,
          label: t(`collections.kind.${value}`),
        }))}
        value={kind}
        onChange={(value) => {
          setKind(value);
          setAmountError(undefined);
        }}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {t(`collections.kindHint.${kind}`)}
      </ThemedText>

      <AppInput
        label={t('collections.create.name')}
        placeholder={t(
          kind === 'care_fund'
            ? 'collections.create.namePlaceholderCareFund'
            : 'collections.create.namePlaceholderIqub',
        )}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setNameError(undefined);
        }}
        error={nameError}
        maxLength={MAX_NAME_LENGTH}
      />

      <AppInput
        label={`${t('collections.create.description')} (${t('collections.create.optional')})`}
        value={description}
        onChangeText={setDescription}
        maxLength={MAX_COLLECTION_DESCRIPTION_LENGTH}
        multiline
      />

      {kind === 'care_fund' ? (
        <AppInput
          label={`${t('collections.create.target')} (${t('collections.create.optional')})`}
          prefix="ETB"
          mode="amount"
          placeholder="0.00"
          value={target}
          onChangeText={(value) => {
            setTarget(value);
            setAmountError(undefined);
          }}
          helperText={t('collections.create.targetHint')}
          error={amountError}
        />
      ) : (
        <>
          <AppInput
            label={t('collections.create.contribution')}
            prefix="ETB"
            mode="amount"
            placeholder="0.00"
            value={contribution}
            onChangeText={(value) => {
              setContribution(value);
              setAmountError(undefined);
            }}
            error={amountError}
          />
          <ChoiceChips
            label={t('collections.create.frequency')}
            options={FREQUENCIES.map((value) => ({
              value,
              label: t(`collections.create.frequencyOptions.${value}`),
            }))}
            value={frequency}
            onChange={setFrequency}
          />
          <ChoiceChips
            label={t('collections.create.start')}
            options={IQUB_START_OFFSET_DAYS.map((days) => ({
              value: days as number,
              label: t(`collections.create.startOptions.d${days}`),
            }))}
            value={startInDays}
            onChange={setStartInDays}
          />
        </>
      )}

      {submitError ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {submitError}
        </ThemedText>
      ) : null}

      <AppButton
        title={t('collections.create.submit')}
        size="lg"
        loading={submitting}
        onPress={handleCreate}
      />
    </ScreenContainer>
  );
}
