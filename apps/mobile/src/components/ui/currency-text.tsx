import { ThemedText, type ThemedTextProps } from '@/components/themed-text';
import { formatMoney, type CurrencyCode } from '@/lib/money';

export type CurrencyTextProps = Omit<ThemedTextProps, 'children'> & {
  /** Integer in minor units: 125000 means ETB 1,250.00. */
  amountMinor: number;
  currency?: CurrencyCode;
  /** Prefix positive amounts with "+" (useful for received payments). */
  showSign?: boolean;
};

export function CurrencyText({
  amountMinor,
  currency = 'ETB',
  showSign = false,
  style,
  ...rest
}: CurrencyTextProps) {
  const sign = showSign && amountMinor > 0 ? '+' : '';

  return (
    <ThemedText
      {...rest}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
    >
      {sign}
      {formatMoney(amountMinor, currency)}
    </ThemedText>
  );
}
