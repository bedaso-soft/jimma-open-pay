import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { LoadingIndicator, QrCode } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { buildReceiverLink } from '@/lib/payment-links';
import { services } from '@/services';
import type { StaticQr } from '@/types/domain';

// Fixed colors on purpose: a bright, high-contrast screen scans best at a counter.
const BACKGROUND = '#FFFFFF';
const TEXT = '#102A43';

export default function QrFullscreenScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [qr, setQr] = useState<StaticQr | null>(null);

  const load = useCallback(async () => {
    try {
      const overview = await services.receive.getOverview();
      setQr(overview.qr);
    } catch {
      router.back();
    }
  }, [router]);

  useEffect(() => {
    void load();
  }, [load]);

  const qrSize = Math.min(width - Spacing.six * 2, 340);

  return (
    <SafeAreaView style={styles.safe}>
      <Pressable
        onPress={() => router.back()}
        hitSlop={16}
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        style={styles.close}
      >
        <Ionicons name="close" size={30} color={TEXT} />
      </Pressable>

      {qr === null ? (
        <LoadingIndicator />
      ) : (
        <View style={styles.content}>
          <ThemedText type="title" style={[styles.text, styles.center]}>
            {t('receive.scanToPay')}
          </ThemedText>
          {qr.active ? (
            <QrCode
              value={buildReceiverLink(qr.token)}
              size={qrSize}
              label={t('receive.staticTitle')}
            />
          ) : (
            <ThemedText style={[styles.text, styles.center]}>
              {t('receive.qrOffTitle')}
            </ThemedText>
          )}
          <ThemedText type="subtitle" style={[styles.text, styles.center]}>
            {qr.receiverName}
          </ThemedText>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  close: {
    alignSelf: 'flex-end',
    padding: Spacing.three,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.four,
    padding: Spacing.four,
  },
  text: {
    color: TEXT,
  },
  center: {
    textAlign: 'center',
  },
});
