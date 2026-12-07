import QRCodeSvg from 'react-native-qrcode-svg';
import { StyleSheet, View } from 'react-native';

import { Radius, Spacing } from '@/constants/theme';

export type QrCodeProps = {
  value: string;
  size?: number;
  /** Read aloud by screen readers. */
  label: string;
};

/**
 * Always black on white, even in dark mode. Scanners need that contrast and
 * a white quiet zone around the code.
 */
export function QrCode({ value, size = 220, label }: QrCodeProps) {
  return (
    <View
      style={styles.frame}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <QRCodeSvg
        value={value}
        size={size}
        color="#000000"
        backgroundColor="#FFFFFF"
        ecl="M"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    padding: Spacing.three,
    borderRadius: Radius.md,
  },
});
