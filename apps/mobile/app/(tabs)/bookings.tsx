import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { colors, formatInrFromMinor, radii, spacing } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import { useSessionStore } from '../../src/store/session.store';
import { ModeBadge, PrimaryButton } from '../../src/components/MobilePrimitives';

interface MobileBooking {
  id: string;
  clientReference: string;
  status: string;
  title: string;
  providerName: string;
  amountMinor: number;
  currency: string;
  pnrOrVoucherCode: string | null;
  sourceMode: string;
}

export default function MobileBookingsScreen() {
  const { user } = useSessionStore();
  const { data, refetch, isLoading } = useQuery({
    queryKey: ['mobile-bookings', user?.id],
    queryFn: () => mobileApiRequest<MobileBooking[]>('/bookings'),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <View style={styles.emptyWrap}>
        <Text style={styles.title}>Sign in on the Profile tab to view your Booking Vault.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <PrimaryButton label={isLoading ? 'Refreshing...' : 'Refresh Booking Vault'} onPress={() => refetch()} />
      {(data || []).map((b) => (
        <View key={b.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <ModeBadge mode={b.sourceMode} />
            <Text style={styles.status}>{b.status}</Text>
          </View>
          <Text style={styles.title}>{b.title}</Text>
          <Text style={styles.sub}>
            {b.providerName} • Ref: {b.clientReference}
          </Text>
          <View style={styles.rowBetween}>
            <Text style={styles.sub}>PNR: {b.pnrOrVoucherCode || 'Pending'}</Text>
            <Text style={styles.price}>{formatInrFromMinor(b.amountMinor, b.currency)}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing[4], gap: spacing[3] },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[6], backgroundColor: colors.neutral[50] },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing[4],
    gap: spacing[1],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  status: { fontSize: 12, fontWeight: '700', color: colors.semantic.successText },
  title: { fontSize: 15, fontWeight: '700', color: colors.neutral[900] },
  sub: { fontSize: 12, color: colors.neutral[600] },
  price: { fontSize: 15, fontWeight: '800', color: colors.neutral[900], fontVariant: ['tabular-nums'] },
});
