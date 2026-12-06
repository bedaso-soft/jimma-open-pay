import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { sanitizeAmountInput } from '@/lib/money';

export type AppInputProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  helperText?: string;
  error?: string;
  /** Fixed text before the value, for example "+251" or "ETB". */
  prefix?: string;
  /** "amount" restricts typing to a money value with at most 2 decimals. */
  mode?: 'text' | 'amount';
  /** Accessibility labels for the password toggle (translate later). */
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
  containerStyle?: StyleProp<ViewStyle>;
};

export function AppInput({
  label,
  helperText,
  error,
  prefix,
  mode = 'text',
  showPasswordLabel = 'Show password',
  hidePasswordLabel = 'Hide password',
  containerStyle,
  secureTextEntry,
  onChangeText,
  onFocus,
  onBlur,
  keyboardType,
  ...rest
}: AppInputProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const isPassword = Boolean(secureTextEntry);
  const isAmount = mode === 'amount';

  const borderColor = error
    ? theme.danger
    : focused
      ? theme.primary
      : theme.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <ThemedText type="smallBold">{label}</ThemedText> : null}

      <View
        style={[
          styles.field,
          { backgroundColor: theme.backgroundElement, borderColor },
        ]}
      >
        {prefix ? (
          <ThemedText themeColor="textSecondary" style={styles.prefix}>
            {prefix}
          </ThemedText>
        ) : null}

        <TextInput
          {...rest}
          style={[styles.input, { color: theme.text }]}
          placeholderTextColor={theme.muted}
          secureTextEntry={isPassword && !passwordVisible}
          keyboardType={isAmount ? 'decimal-pad' : keyboardType}
          onChangeText={(text) =>
            onChangeText?.(isAmount ? sanitizeAmountInput(text) : text)
          }
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          accessibilityLabel={rest.accessibilityLabel ?? label}
        />

        {isPassword ? (
          <Pressable
            onPress={() => setPasswordVisible((visible) => !visible)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={
              passwordVisible ? hidePasswordLabel : showPasswordLabel
            }
          >
            <Ionicons
              name={passwordVisible ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color={theme.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <ThemedText
          type="small"
          themeColor="dangerText"
          accessibilityLiveRegion="polite"
        >
          {error}
        </ThemedText>
      ) : helperText ? (
        <ThemedText type="small" themeColor="textSecondary">
          {helperText}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  prefix: {
    fontSize: 16,
    fontWeight: '600',
  },
  input: {
    flex: 1,
    // 16px keeps the text comfortably readable and avoids tiny input text.
    fontSize: 16,
    paddingVertical: Spacing.two,
  },
});
