import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  AppButton,
  AppCard,
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorState,
  LoadingIndicator,
  QrCode,
  ScreenContainer,
  SectionHeader,
  TestBanner,
} from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { buildReceiverLink } from '@/lib/payment-links';

import { RequestRow } from './request-row';
import { ShareActions } from './share-actions';
import { useReceive } from './use-receive';

const MAX_LISTED_REQUESTS = 10;

export default function ReceiveScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useTranslation();
  const { state, busy, actionFailed, reload, rotate, setActive } = useReceive();
  const [dialog, setDialog] = useState<'rotate' | 'turnOff' | null>(null);

  const header = (
    <AppHeader
      title={t('receive.title')}
      onBack={() => router.back()}
      backLabel={t('common.back')}
    />
  );

  if (state.status === 'loading') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <LoadingIndicator label={t('common.loading')} />
      </ScreenContainer>
    );
  }

  if (state.status === 'error') {
    return (
      <ScreenContainer scroll={false} hasTabBar={false}>
        {header}
        <ErrorState
          title={t('home.errorTitle')}
          description={t('receive.errors.loadFailed')}
          retryLabel={t('common.retry')}
          onRetry={reload}
        />
      </ScreenContainer>
    );
  }

  const { qr, requests, canManageQr, canCreateRequests } = state.data;
  const link = buildReceiverLink(qr.token);

  async function confirmDialog() {
    const current = dialog;
    if (current === 'rotate') {
      await rotate();
    } else if (current === 'turnOff') {
      await setActive(false);
    }
    setDialog(null);
  }

  return (
    <ScreenContainer hasTabBar={false}>
      {header}

      <TestBanner />

      <AppCard style={styles.qrCard}>
        <ThemedText type="subtitle" style={styles.center}>
          {t('receive.staticTitle')}
        </ThemedText>

        {qr.active ? (
          <>
            <QrCode value={link} label={t('receive.staticTitle')} />
            <ThemedText type="smallBold" style={styles.center}>
              {qr.receiverName}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {t('receive.staticHint')}
            </ThemedText>
            <ShareActions
              link={link}
              message={t('receive.shareStatic', { name: qr.receiverName })}
            />
            <AppButton
              title={t('receive.fullScreen')}
              icon="expand-outline"
              variant="ghost"
              onPress={() => router.push('/receive/qr')}
            />
          </>
        ) : (
          <View style={styles.off}>
            <Ionicons name="qr-code-outline" size={48} color={theme.muted} />
            <ThemedText type="smallBold" style={styles.center}>
              {t('receive.qrOffTitle')}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
              {t('receive.qrOffBody')}
            </ThemedText>
            {canManageQr ? (
              <AppButton
                title={t('receive.turnOn')}
                loading={busy}
                onPress={() => setActive(true)}
              />
            ) : null}
          </View>
        )}
      </AppCard>

      {canManageQr && qr.active ? (
        <View style={styles.section}>
          <SectionHeader title={t('receive.manageQr')} />
          <View style={styles.manageRow}>
            <AppButton
              title={t('receive.rotate')}
              icon="refresh-outline"
              variant="secondary"
              disabled={busy}
              onPress={() => setDialog('rotate')}
              style={styles.manageButton}
            />
            <AppButton
              title={t('receive.turnOff')}
              icon="power-outline"
              variant="danger"
              disabled={busy}
              onPress={() => setDialog('turnOff')}
              style={styles.manageButton}
            />
          </View>
        </View>
      ) : null}

      {actionFailed ? (
        <ThemedText type="small" themeColor="dangerText" accessibilityRole="alert">
          {t('receive.errors.failed')}
        </ThemedText>
      ) : null}

      <View style={styles.section}>
        <SectionHeader
          title={t('receive.requests')}
          actionLabel={canCreateRequests ? t('receive.newRequest') : undefined}
          onAction={() => router.push('/receive/new')}
        />

        {requests.length === 0 ? (
          <AppCard>
            <EmptyState
              icon="document-text-outline"
              title={t('receive.noRequestsTitle')}
              description={t('receive.noRequestsBody')}
              actionLabel={canCreateRequests ? t('receive.create') : undefined}
              onAction={() => router.push('/receive/new')}
            />
          </AppCard>
        ) : (
          <AppCard padded={false}>
            {requests.slice(0, MAX_LISTED_REQUESTS).map((request, index, list) => (
              <RequestRow
                key={request.id}
                request={request}
                showDivider={index < list.length - 1}
                onPress={() =>
                  router.push({
                    pathname: '/receive/[id]',
                    params: { id: request.id },
                  })
                }
              />
            ))}
          </AppCard>
        )}
      </View>

      <ConfirmationDialog
        visible={dialog === 'rotate'}
        title={t('receive.rotateConfirmTitle')}
        message={t('receive.rotateConfirmBody')}
        confirmLabel={t('receive.rotate')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      />
      <ConfirmationDialog
        visible={dialog === 'turnOff'}
        title={t('receive.turnOffConfirmTitle')}
        message={t('receive.turnOffConfirmBody')}
        confirmLabel={t('receive.turnOff')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={busy}
        onConfirm={confirmDialog}
        onCancel={() => setDialog(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  qrCard: {
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
  off: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
  },
  section: {
    gap: Spacing.three,
  },
  manageRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  manageButton: {
    flex: 1,
  },
});
