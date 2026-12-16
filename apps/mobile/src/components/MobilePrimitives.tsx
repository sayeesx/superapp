import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, touchTargetMinPx } from '@sutra/design-system';

export function ModeBadge({ mode }: { mode: string }) {
  const palette =
    colors.integrationMode[mode as keyof typeof colors.integrationMode] ||
    colors.integrationMode.DEMO;

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Integration status: ${palette.label}`}
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.badgeText, { color: palette.text }]}>{palette.label}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing[2],
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  button: {
    minHeight: touchTargetMinPx + 4,
    borderRadius: radii.md,
    backgroundColor: colors.brand[600],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[4],
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    backgroundColor: colors.brand[700],
  },
  buttonText: {
    color: colors.neutral[0],
    fontSize: 14,
    fontWeight: '700',
  },
});
