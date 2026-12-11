import { StyleSheet, View } from 'react-native';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ProgressBarProps = {
  /** 0 to 100. */
  percent: number;
  /** Read aloud by screen readers, for example "30% of the goal". */
  label: string;
};

export function ProgressBar({ percent, label }: ProgressBarProps) {
  const theme = useTheme();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
      style={[styles.track, { backgroundColor: theme.border }]}
    >
      <View
        style={[
          styles.fill,
          { width: `${clamped}%`, backgroundColor: theme.primary },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 10,
    borderRadius: Radius.pill,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radius.pill,
  },
});
