import { useTranslation } from 'react-i18next';

import { CurrencyText, IconCircle, ListRow, StatusBadge } from '@/components/ui';
import { formatPhone } from '@/lib/phone';
import { formatRelativeTime } from '@/lib/time';
import type { Contribution } from '@/types/domain';
import type { ReactNode } from 'react';

export type ContributionRowProps = {
  contribution: Contribution;
  showDivider?: boolean;
  /** Replaces the status badge, for example with an "Assign" button. */
  action?: ReactNode;
};

export function ContributionRow({
  contribution,
  showDivider,
  action,
}: ContributionRowProps) {
  const { t } = useTranslation();

  return (
    <ListRow
      showDivider={showDivider}
      leading={<IconCircle name="person-outline" size={40} />}
      title={contribution.contributorName}
      subtitle={`${formatPhone(contribution.contributorPhone)} · ${formatRelativeTime(
        contribution.createdAt,
        t,
      )}`}
      trailing={
        <>
          <CurrencyText
            type="smallBold"
            amountMinor={contribution.amountMinor}
            currency={contribution.currency}
          />
          {action ?? <StatusBadge status={contribution.status} size="sm" />}
        </>
      }
    />
  );
}
