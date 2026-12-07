import type { BadgeStatus } from '@/components/ui';
import type { PaymentRequestStatus } from '@/types/domain';

/**
 * Maps a payment request's status to the shared status badge.
 * A "paid" request has a confirmed transaction behind it, so it uses the
 * confirmed look but reads "Paid".
 */
export function requestBadge(status: PaymentRequestStatus): {
  status: BadgeStatus;
  labelKey?: string;
} {
  switch (status) {
    case 'paid':
      return { status: 'confirmed', labelKey: 'receive.status.paid' };
    case 'pending':
      return { status: 'pending' };
    case 'expired':
      return { status: 'expired' };
    case 'cancelled':
      return { status: 'cancelled' };
  }
}
