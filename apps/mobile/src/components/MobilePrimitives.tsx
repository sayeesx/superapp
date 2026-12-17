import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing, touchTargetMinPx } from '@sutra/design-system';

export function ModeBadge({
  mode,
  tone = 'light',
}: {
  mode: string;
  tone?: 'light' | 'dark';
}) {
  const palette =
    colors.integrationMode[mode as keyof typeof colors.integrationMode] ||
    colors.integrationMode.DEMO;

  const isDark = tone === 'dark';

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`Status: ${palette.label}`}
      style={[
        styles.badge,
        {
          backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
          borderColor: isDark ? 'rgba(255,255,255,0.14)' : '#E2E8F0',
        },
      ]}
    >
      <Text style={[styles.badgeText, { color: isDark ? '#CBD5E1' : '#475569' }]}>
        {palette.label}
      </Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  variant = 'careem',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'careem' | 'talabat' | 'outline';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'talabat' && styles.buttonTalabat,
        variant === 'outline' && styles.buttonOutline,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === 'outline' && styles.buttonOutlineText,
        ]}
      >
        {label}
      </Text>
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
    fontSize: 10,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.2,
  },
  button: {
    minHeight: touchTargetMinPx + 4,
    borderRadius: radii.pill,
    backgroundColor: colors.brand[500],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[5],
  },
  buttonTalabat: {
    backgroundColor: colors.talabat[500],
  },
  buttonOutline: {
    backgroundColor: colors.neutral[0],
    borderWidth: 1.5,
    borderColor: colors.neutral[200],
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  buttonText: {
    color: colors.neutral[0],
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
  },
  buttonOutlineText: {
    color: colors.neutral[900],
  },
});
