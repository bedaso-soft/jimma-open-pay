import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AppCard, QrCode } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { buildCollectionLink } from '@/lib/payment-links';
import { ShareActions } from '@/features/receive/share-actions';
import type { Collection } from '@/types/domain';

export type ShareCardProps = {
  collection: Collection;
};

export function ShareCard({ collection }: ShareCardProps) {
  const { t } = useTranslation();
  const link = buildCollectionLink(collection.token);

  return (
    <AppCard style={styles.card}>
      <ThemedText type="subtitle" style={styles.center}>
        {t('collections.detail.contributionLink')}
      </ThemedText>
      <QrCode value={link} size={180} label={t('collections.detail.contributionLink')} />
      <ShareActions
        link={link}
        message={t('collections.detail.shareMessage', { name: collection.name })}
      />
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {t('collections.detail.linkNote')}
      </ThemedText>
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
});
