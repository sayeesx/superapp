import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Tactile micro-haptics inspired by Swiggy, Apple Wallet, and CRED.
 * Safely no-ops on Web or unsupported hardware.
 */
export function triggerSelectionHaptic() {
  if (Platform.OS === 'web') return;
  void Haptics.selectionAsync().catch(() => {
    /* ignore */
  });
}

export function triggerImpactHaptic(style: 'light' | 'medium' = 'light') {
  if (Platform.OS === 'web') return;
  const mapped =
    style === 'medium'
      ? Haptics.ImpactFeedbackStyle.Medium
      : Haptics.ImpactFeedbackStyle.Light;
  void Haptics.impactAsync(mapped).catch(() => {
    /* ignore */
  });
}

export function triggerSuccessHaptic() {
  if (Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {
    /* ignore */
  });
}
