import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, View } from 'react-native';

import { AppButton } from '@/components/ui';
import { Spacing } from '@/constants/theme';

export type ShareActionsProps = {
  link: string;
  /** Text sent together with the link when sharing. */
  message: string;
};

/** Share and Copy link buttons used by the static QR and by each request. */
export function ShareActions({ link, message }: ShareActionsProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, []);

  async function handleShare() {
    try {
      await Share.share({ message: `${message}\n${link}` });
    } catch {
      // Closing the share sheet or a share error needs no message.
    }
  }

  async function handleCopy() {
    await Clipboard.setStringAsync(link);
    setCopied(true);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <View style={styles.row}>
      <AppButton
        title={t('receive.share')}
        icon="share-outline"
        variant="secondary"
        onPress={handleShare}
        style={styles.button}
      />
      <AppButton
        title={copied ? t('receive.copied') : t('receive.copyLink')}
        icon={copied ? 'checkmark' : 'copy-outline'}
        variant="secondary"
        onPress={handleCopy}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    flex: 1,
  },
});
