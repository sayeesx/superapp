import React, { useState } from 'react';
import { Text, TextInput } from 'react-native';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { MAX_FONT_MULTIPLIER } from '../src/lib/responsive';

// Ensure Manrope defaults + clamp Android/iOS system font scaling so screens never appear zoomed/oversized
const TextWithDefaults = Text as unknown as {
  defaultProps?: { style?: unknown; allowFontScaling?: boolean; maxFontSizeMultiplier?: number };
};
TextWithDefaults.defaultProps = {
  ...TextWithDefaults.defaultProps,
  allowFontScaling: true,
  maxFontSizeMultiplier: MAX_FONT_MULTIPLIER,
  style: [{ fontFamily: 'Manrope_400Regular' }, TextWithDefaults.defaultProps?.style],
};

const InputWithDefaults = TextInput as unknown as {
  defaultProps?: { style?: unknown; allowFontScaling?: boolean; maxFontSizeMultiplier?: number };
};
InputWithDefaults.defaultProps = {
  ...InputWithDefaults.defaultProps,
  allowFontScaling: true,
  maxFontSizeMultiplier: MAX_FONT_MULTIPLIER,
  style: [{ fontFamily: 'Manrope_400Regular' }, InputWithDefaults.defaultProps?.style],
};

export default function RootLayout() {
  const [queryClient] = useState(() => new QueryClient());
  const [fontsLoaded] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            animationDuration: 160,
            gestureEnabled: true,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
          <Stack.Screen
            name="search"
            options={{ animation: 'fade_from_bottom', animationDuration: 150 }}
          />
          <Stack.Screen
            name="category/[code]"
            options={{ animation: 'slide_from_right', animationDuration: 160 }}
          />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
