import React from 'react';
import { Tabs } from 'expo-router';
import { colors } from '@sutra/design-system';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brand[600],
        tabBarInactiveTintColor: colors.neutral[500],
        tabBarStyle: {
          backgroundColor: colors.neutral[0],
          borderTopColor: colors.neutral[200],
          height: 62,
          paddingBottom: 8,
        },
        headerStyle: { backgroundColor: colors.neutral[50] },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Sutra Home', tabBarLabel: 'Home' }} />
      <Tabs.Screen name="search" options={{ title: 'Global Search', tabBarLabel: 'Search' }} />
      <Tabs.Screen name="rides" options={{ title: 'Rides & Travel', tabBarLabel: 'Book' }} />
      <Tabs.Screen name="bookings" options={{ title: 'Booking Vault', tabBarLabel: 'Bookings' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarLabel: 'Profile' }} />
    </Tabs>
  );
}
