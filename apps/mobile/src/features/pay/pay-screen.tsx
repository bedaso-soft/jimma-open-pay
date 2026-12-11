import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  AppInput,
  CurrencyText,
  IconCircle,
  ListRow,
  ScreenContainer,
  SectionHeader,
  TestBadge,
  TestBanner,
} from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatMoney } from '@/lib/money';
import { parsePaymentLink } from '@/lib/payment-links';
import { services } from '@/services';
import type { DemoReceiver } from '@/types/domain';

export default function PayScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();

  const [permission, requestPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [linkError, setLinkError] = useState<string | undefined>();
  const [demo, setDemo] = useState<DemoReceiver[]>([]);
  // Stops one QR from being handled many times while it stays in view.
  const locked = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      locked.current = false;
      services.pay
        .listDemoReceivers()
        .then(setDemo)
        .catch(() => undefined);
      return () => setFocused(false);
    }, []),
  );

  function openTarget(kind: 'receiver' | 'request' | 'collection', token: string) {
    if (kind === 'collection') {
      setScanError(t('pay.collectionLater'));
      setLinkError(t('pay.collectionLater'));
      setTimeout(() => {
        locked.current = false;
        setScanError(null);
      }, 3500);
      return;
    }
    router.push({ pathname: '/pay/confirm', params: { kind, token } });
  }

  function handleScanned({ data }: { data: string }) {
    if (locked.current) {
      return;
    }
    locked.current = true;

    const parsed = parsePaymentLink(data);
    if (!parsed) {
      setScanError(t('pay.invalidCode'));
      setTimeout(() => {
        locked.current = false;
        setScanError(null);
      }, 2500);
      return;
    }
    openTarget(parsed.type, parsed.token);
  }

  function handleLink() {
    const parsed = parsePaymentLink(link);
    if (!parsed) {
      setLinkError(t('pay.invalidCode'));
      return;
    }
    setLinkError(undefined);
    openTarget(parsed.type, parsed.token);
  }

  const granted = permission?.granted === true;
  const canAskAgain = permission?.canAskAgain !== false;

  return (
    <ScreenContainer hasTabBar={false}>
      <AppHeader
        title={t('pay.title')}
        onBack={() => router.back()}
        backLabel={t('common.back')}
      />

      <TestBanner />

      {granted ? (
        <View style={styles.cameraBlock}>
          <View style={styles.cameraFrame}>
            {focused ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleScanned}
              />
            ) : null}
            <View pointerEvents="none" style={styles.overlay}>
              <View style={styles.target} />
            </View>
          </View>
          {scanError ? (
            <ThemedText
              type="smallBold"
              themeColor="dangerText"
              style={styles.center}
              accessibilityRole="alert"
            >
              {scanError}
            </ThemedText>
          ) : (
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {t('pay.scanHint')}
            </ThemedText>
          )}
        </View>
      ) : (
        <AppCard style={styles.permissionCard}>
          <IconCircle name="camera-outline" size={56} />
          <ThemedText type="subtitle" style={styles.center}>
            {t('pay.cameraNeededTitle')}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {t('pay.cameraNeededBody')}
          </ThemedText>
          {permission === null ? null : canAskAgain ? (
            <AppButton
              title={t('pay.allowCamera')}
              icon="camera-outline"
              onPress={() => void requestPermission()}
            />
          ) : (
            <AppButton
              title={t('pay.openSettings')}
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          )}
        </AppCard>
      )}

      <View style={styles.section}>
        <SectionHeader title={t('pay.pasteTitle')} />
        <AppInput
          label={t('pay.pasteLabel')}
          placeholder={t('pay.pastePlaceholder')}
          value={link}
          onChangeText={(value) => {
            setLink(value);
            setLinkError(undefined);
          }}
          error={linkError}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <AppButton
          title={t('pay.continue')}
          variant="secondary"
          disabled={link.trim().length === 0}
          onPress={handleLink}
        />
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('pay.demoTitle')} />
        <ThemedText type="small" themeColor="textSecondary">
          {t('pay.demoBody')}
        </ThemedText>
        <AppCard padded={false}>
          {demo.map((receiver, index) => (
            <ListRow
              key={receiver.id}
              showDivider={index < demo.length - 1}
              onPress={receiver.paid ? undefined : () => openTarget(receiver.kind, receiver.token)}
              leading={<IconCircle name="storefront-outline" size={44} />}
              title={
                <View style={styles.titleRow}>
                  <ThemedText style={styles.title} numberOfLines={1}>
                    {receiver.name}
                  </ThemedText>
                  <TestBadge />
                </View>
              }
              subtitle={
                receiver.paid
                  ? t('pay.demoPaid')
                  : receiver.amountMinor === null
                    ? t('pay.demoAnyAmount')
                    : t('pay.demoFixed', { amount: formatMoney(receiver.amountMinor) })
              }
              trailing={
                receiver.paid ? (
                  <Ionicons name="checkmark-circle" size={22} color={theme.success} />
                ) : (
                  <Ionicons name="chevron-forward" size={20} color={theme.muted} />
                )
              }
            />
          ))}
        </AppCard>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  cameraBlock: {
    gap: Spacing.three,
  },
  cameraFrame: {
    width: '100%',
    aspectRatio: 1,
    maxHeight: 360,
    alignSelf: 'center',
    borderRadius: Radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  target: {
    width: '62%',
    aspectRatio: 1,
    borderRadius: Radius.lg,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  center: {
    textAlign: 'center',
  },
  permissionCard: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  section: {
    gap: Spacing.three,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontWeight: '600',
    flexShrink: 1,
  },
});
