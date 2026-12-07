import { useTranslation } from 'react-i18next';

import { CurrencyText, IconCircle, ListRow, StatusBadge } from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { formatRelativeTime } from '@/lib/time';
import type { PaymentRequest } from '@/types/domain';

import { requestBadge } from './request-status';

export type RequestRowProps = {
  request: PaymentRequest;
  showDivider?: boolean;
  onPress: () => void;
};

export function RequestRow({ request, showDivider, onPress }: RequestRowProps) {
  const { t } = useTranslation();
  const badge = requestBadge(request.status);
  const title = request.description || request.reference;

  return (
    <ListRow
      showDivider={showDivider}
      onPress={onPress}
      accessibilityLabel={`${title}, ${formatMoney(request.amountMinor, request.currency)}`}
      leading={<IconCircle name="document-text-outline" size={40} />}
      title={title}
      subtitle={`${request.reference} · ${formatRelativeTime(request.createdAt, t)}`}
      trailing={
        <>
          <CurrencyText
            type="smallBold"
            amountMinor={request.amountMinor}
            currency={request.currency}
          />
          <StatusBadge
            status={badge.status}
            size="sm"
            label={badge.labelKey ? t(badge.labelKey) : undefined}
          />
        </>
      }
    />
  );
}
