import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@sutra/design-system';
import { LivingMuseCharacter } from '../../src/components/LivingMuseCharacter';

function AiNavbarButton({ focused }: { focused: boolean }) {
  return (
    <View style={[styles.aiMuseWrap, focused && styles.aiMuseWrapFocused]}>
      <LivingMuseCharacter size={38} variant="navbar" focused={focused} />
    </View>
  );
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 12);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#111418',
        tabBarInactiveTintColor: '#8F98A6',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#ECEEF2',
          borderTopWidth: 1,
          height: 68 + bottomInset,
          paddingTop: 5,
          paddingBottom: bottomInset,
          elevation: 0,
          overflow: 'visible',
        },
        tabBarIconStyle: {
          width: 44,
          height: 36,
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'visible',
        },
        tabBarLabelStyle: {
          fontSize: 11,
          lineHeight: 13,
          fontFamily: 'Manrope_600SemiBold',
          marginTop: 2,
          includeFontPadding: false,
        },
        headerStyle: {
          backgroundColor: '#FFFFFF',
          shadowColor: 'transparent',
          elevation: 0,
        },
        headerTintColor: colors.neutral[900],
        headerTitleStyle: { fontFamily: 'Manrope_800ExtraBold', fontSize: 17 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          headerShown: false,
          tabBarLabel: 'Home',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={22}
              color={typeof color === 'string' ? color : '#8F98A6'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="offers"
        options={{
          headerShown: false,
          tabBarLabel: 'Offers',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'pricetag' : 'pricetag-outline'}
              size={21}
              color={typeof color === 'string' ? color : '#8F98A6'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          headerShown: false,
          tabBarLabel: 'AI',
          tabBarActiveTintColor: '#4F46E5',
          tabBarIcon: ({ focused }) => <AiNavbarButton focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          headerShown: false,
          tabBarLabel: 'Activity',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'receipt' : 'receipt-outline'}
              size={21}
              color={typeof color === 'string' ? color : '#8F98A6'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          headerShown: false,
          tabBarLabel: 'Account',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'person-circle' : 'person-circle-outline'}
              size={23}
              color={typeof color === 'string' ? color : '#8F98A6'}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  aiMuseWrap: {
    width: 40,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  aiMuseWrapFocused: {
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
  },
});
