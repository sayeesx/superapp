import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { colors, radii, spacing } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import { useSessionStore } from '../../src/store/session.store';
import { ModeBadge } from '../../src/components/MobilePrimitives';

interface HomeData {
  environmentMode: string;
  categories: Array<{ code: string; name: string; description: string; primaryMode: string }>;
}

export default function MobileHomeScreen() {
  const { user, city } = useSessionStore();
  const { data, isLoading, error } = useQuery({
    queryKey: ['mobile-home', city],
    queryFn: () => mobileApiRequest<HomeData>(`/home?city=${encodeURIComponent(city)}`),
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <ModeBadge mode={data?.environmentMode || 'SANDBOX'} />
        <Text style={styles.greeting}>
          {user ? `Namaste, ${user.displayName}` : `Discovering ${city}`}
        </Text>
        <Text style={styles.subtext}>
          One Indian super app for compliant ride comparison, intercity bus &amp; hotel bookings, transit, and food.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Service Categories</Text>
      {isLoading && <Text style={styles.muted}>Loading live category registry...</Text>}
      {error && <Text style={styles.error}>Unable to reach API: {error.message}</Text>}

      {(data?.categories || []).map((cat) => (
        <View key={cat.code} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{cat.name}</Text>
            <ModeBadge mode={cat.primaryMode} />
          </View>
          <Text style={styles.cardDesc}>{cat.description}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing[4], gap: spacing[3] },
  heroCard: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing[5],
    gap: spacing[2],
  },
  greeting: { fontSize: 22, fontWeight: '800', color: colors.neutral[900] },
  subtext: { fontSize: 14, color: colors.neutral[600], lineHeight: 20 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.neutral[900], marginTop: spacing[2] },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing[4],
    gap: spacing[1],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.neutral[900] },
  cardDesc: { fontSize: 13, color: colors.neutral[600] },
  muted: { fontSize: 13, color: colors.neutral[500] },
  error: { fontSize: 13, color: colors.semantic.dangerText },
});
