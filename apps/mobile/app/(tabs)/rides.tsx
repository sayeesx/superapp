import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, formatInrFromMinor, radii, spacing } from '@sutra/design-system';
import type { QuoteItemView } from '@sutra/contracts';
import { mobileApiRequest } from '../../src/lib/api';
import { useSessionStore } from '../../src/store/session.store';
import { ModeBadge, PrimaryButton } from '../../src/components/MobilePrimitives';

export default function MobileRidesAndBusScreen() {
  const { user } = useSessionStore();
  const [quotes, setQuotes] = useState<QuoteItemView[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function searchCategory(categoryCode: 'travel_bus' | 'mobility') {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await mobileApiRequest<{ comparableQuotes: QuoteItemView[] }>('/searches', {
        method: 'POST',
        body: {
          categoryCode,
          origin: { name: categoryCode === 'travel_bus' ? 'Kozhikode' : 'MG Road, Kochi' },
          destination: { name: categoryCode === 'travel_bus' ? 'Kochi' : 'Cochin Airport' },
          passengers: 1,
        },
      });
      setQuotes(res.comparableQuotes);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Search error');
    } finally {
      setBusy(false);
    }
  }

  async function quickSandboxBook(quote: QuoteItemView) {
    if (!user) {
      setStatusMsg('Please sign in on the Profile tab before creating a booking.');
      return;
    }
    setBusy(true);
    try {
      const booking = await mobileApiRequest<{ booking: { id: string; clientReference: string } }>('/bookings', {
        method: 'POST',
        idempotencyKey: `mob-${quote.id.slice(0, 8)}-${Date.now()}`,
        body: {
          quoteId: quote.id,
          contactName: user.displayName,
          contactPhone: user.phoneE164,
        },
      });
      const intent = await mobileApiRequest<{ paymentId: string }>(`/bookings/${booking.booking.id}/payment-intent`, {
        method: 'POST',
      });
      const auth = await mobileApiRequest<Record<string, unknown>>(`/payments/${intent.paymentId}/sandbox-authorize`, {
        method: 'POST',
        body: { outcome: 'CAPTURED' },
      });
      const verified = await mobileApiRequest<{ bookingStatus: string; pnrOrVoucherCode?: string }>('/payments/verify', {
        method: 'POST',
        body: auth,
      });
      setStatusMsg(
        `Status: ${verified.bookingStatus} • Ref: ${booking.booking.clientReference} • PNR: ${verified.pnrOrVoucherCode || 'N/A'}`,
      );
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Booking failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <PrimaryButton label="Bus Sandbox" onPress={() => searchCategory('travel_bus')} disabled={busy} />
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton label="Compare Rides" onPress={() => searchCategory('mobility')} disabled={busy} />
        </View>
      </View>

      {statusMsg && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>{statusMsg}</Text>
        </View>
      )}

      {quotes.map((q) => (
        <View key={q.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <ModeBadge mode={q.mode} />
            <Text style={styles.price}>{formatInrFromMinor(q.amountMinor, q.currency)}</Text>
          </View>
          <Text style={styles.title}>{q.title}</Text>
          <Text style={styles.sub}>{q.subtitle}</Text>
          <PrimaryButton label="Verify & Book (Sandbox)" onPress={() => quickSandboxBook(q)} disabled={busy} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing[4], gap: spacing[3] },
  row: { flexDirection: 'row', gap: spacing[2] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  notice: {
    backgroundColor: colors.semantic.infoBg,
    borderColor: colors.semantic.infoBorder,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing[3],
  },
  noticeText: { color: colors.semantic.infoText, fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing[4],
    gap: spacing[2],
  },
  price: { fontSize: 18, fontWeight: '800', color: colors.neutral[900], fontVariant: ['tabular-nums'] },
  title: { fontSize: 15, fontWeight: '700', color: colors.neutral[900] },
  sub: { fontSize: 13, color: colors.neutral[600] },
});
