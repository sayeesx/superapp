import React, { useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { formatInrFromMinor, radii } from '@sutra/design-system';
import { SutraLottie } from './SutraLottie';
import { triggerSuccessHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

export interface TicketPassPayload {
  kind: 'MOVIE' | 'FLIGHT' | 'BUS' | 'HOTEL' | 'METRO' | 'RIDE' | 'INSTAMART';
  mode: string;
  headline: string;
  subheadline: string;
  referenceCode: string;
  primaryBadge?: string;
  amountMinor: number;
  currency?: string;
  fields: Array<{ label: string; value: string }>;
  footerNote: string;
}

const PASS_THEMES: Record<TicketPassPayload['kind'], { grad: readonly [string, string]; accent: string; dark: boolean }> = {
  MOVIE: { grad: ['#3B0726', '#9D174D'], accent: '#EC4899', dark: true },
  FLIGHT: { grad: ['#071A33', '#0C4A6E'], accent: '#0284C7', dark: true },
  BUS: { grad: ['#0B2545', '#1D4ED8'], accent: '#1D4ED8', dark: false },
  HOTEL: { grad: ['#2E1065', '#6D28D9'], accent: '#6D28D9', dark: false },
  METRO: { grad: ['#042E1D', '#0D8D5C'], accent: '#0D8D5C', dark: false },
  RIDE: { grad: ['#0F172A', '#1E293B'], accent: '#0F172A', dark: false },
  INSTAMART: { grad: ['#042E1D', '#0D8D5C'], accent: '#0D8D5C', dark: false },
};

/**
 * Apple Wallet / CRED-grade perforated Boarding Pass & Digital M-Ticket Confirmation Sheet
 * with 3D Celebration Stage (3D Checkmark + 3D Party Popper + Lottie Confetti Burst).
 */
export function BookingSuccessModal({
  visible,
  ticket,
  onClose,
  onViewBookings,
}: {
  visible: boolean;
  ticket: TicketPassPayload | null;
  onClose: () => void;
  onViewBookings?: () => void;
}) {
  const { gutter, rf } = useResponsive();
  useEffect(() => {
    if (visible && ticket) {
      triggerSuccessHaptic();
    }
  }, [visible, ticket]);

  if (!ticket) return null;

  const theme = PASS_THEMES[ticket.kind];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={[styles.sheet, theme.dark && styles.sheetDark]}>
          <View style={[styles.handle, theme.dark && { backgroundColor: '#334155' }]} />
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.scrollContent, { paddingHorizontal: gutter }]}
          >
            {/* 3D Celebration Stage (3D Checkmark + 3D Party Popper + Lottie Confetti) */}
            <View style={styles.celebrationWrap}>
              <SutraLottie name="orderConfirmed" size={132} loop={false} autoPlay />
              <Text style={[styles.celebrationTitle, { fontSize: rf(19.5) }, theme.dark && { color: '#FFFFFF' }]}>
                {ticket.headline}
              </Text>
              <Text style={[styles.celebrationSub, theme.dark && { color: '#94A3B8' }]}>
                {ticket.subheadline}
              </Text>
            </View>

            {/* Sculpted Perforated Apple-Wallet Boarding Pass / M-Ticket Card */}
            <View style={[styles.passCard, theme.dark && styles.passCardDark]}>
              <LinearGradient
                colors={theme.grad}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.passHeader}
              >
                <View style={styles.passHeaderTop}>
                  <Text style={styles.passBrand}>SUTRA DIGITAL PASS</Text>
                  <View style={styles.passPill}>
                    <Text style={styles.passPillText}>{ticket.primaryBadge || ticket.kind}</Text>
                  </View>
                </View>
                <Text style={styles.passRefLabel}>VERIFIED PNR / PASS CODE</Text>
                <Text style={[styles.passRefValue, { fontSize: rf(20) }]}>{ticket.referenceCode}</Text>
              </LinearGradient>

              {/* Bento Metadata Grid */}
              <View style={styles.gridWrap}>
                {ticket.fields.map((f) => (
                  <View key={f.label} style={styles.gridCell}>
                    <Text style={[styles.cellLabel, theme.dark && { color: '#64748B' }]}>
                      {f.label}
                    </Text>
                    <Text
                      style={[styles.cellValue, theme.dark && { color: '#F8FAFC' }]}
                      numberOfLines={2}
                    >
                      {f.value}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Perforated Tear Line */}
              <View style={styles.tearRow}>
                <View style={[styles.notchLeft, theme.dark && { backgroundColor: '#0E1018' }]} />
                <View style={[styles.dashedLine, theme.dark && { borderBottomColor: '#262B3D' }]} />
                <View style={[styles.notchRight, theme.dark && { backgroundColor: '#0E1018' }]} />
              </View>

              {/* Bottom QR & Fare Summary */}
              <View style={styles.qrFooter}>
                <View style={styles.qrBox}>
                  <MaterialCommunityIcons name="qrcode" size={70} color="#0F172A" />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.totalLabel, theme.dark && { color: '#94A3B8' }]}>
                    Total Settled
                  </Text>
                  <Text style={[styles.totalAmount, { fontSize: rf(19) }, theme.dark && { color: '#FFFFFF' }]}>
                    {formatInrFromMinor(ticket.amountMinor, ticket.currency || 'INR')}
                  </Text>
                  <Text style={[styles.qrHint, theme.dark && { color: '#94A3B8' }]}>
                    {ticket.footerNote}
                  </Text>
                </View>
              </View>
            </View>

            {/* Actions */}
            <View style={styles.btnRow}>
              {onViewBookings && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="View all bookings"
                  onPress={() => {
                    onClose();
                    onViewBookings();
                  }}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    theme.dark && styles.secondaryBtnDark,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons name="wallet-outline" size={16} color={theme.dark ? '#FFFFFF' : '#111418'} />
                  <Text style={[styles.secondaryBtnText, theme.dark && { color: '#FFFFFF' }]}>
                    Passbook
                  </Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Done"
                onPress={onClose}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: theme.accent },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text style={styles.primaryBtnText}>Done</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 10, 18, 0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#F5F6F8',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    maxHeight: '90%',
    paddingTop: 10,
  },
  sheetDark: {
    backgroundColor: '#0E1018',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
    marginBottom: 4,
  },
  scrollContent: {
    paddingHorizontal: 15,
    paddingBottom: 24,
    gap: 12,
  },
  celebrationWrap: {
    alignItems: 'center',
    gap: 4,
    paddingTop: 2,
  },
  celebrationTitle: {
    fontSize: 21,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#111418',
    textAlign: 'center',
    letterSpacing: -0.35,
  },
  celebrationSub: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: '#47505E',
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  passCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E8ED',
  },
  passCardDark: {
    backgroundColor: '#161926',
    borderColor: 'rgba(255,255,255,0.1)',
  },
  passHeader: {
    padding: 17,
    gap: 4,
  },
  passHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  foilDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FDE047',
  },
  passBrand: {
    fontSize: 10.5,
    fontFamily: 'Manrope_800ExtraBold',
    color: 'rgba(255,255,255,0.88)',
    letterSpacing: 1.2,
  },
  passPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3.5,
  },
  passPillText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontFamily: 'Manrope_800ExtraBold',
  },
  passRefLabel: {
    fontSize: 10,
    fontFamily: 'Manrope_600SemiBold',
    color: 'rgba(255,255,255,0.72)',
    letterSpacing: 0.8,
  },
  passRefValue: {
    fontSize: 23,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
    letterSpacing: 1.1,
    fontVariant: ['tabular-nums'],
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingVertical: 15,
    rowGap: 13,
  },
  gridCell: {
    width: '50%',
    paddingRight: 8,
    gap: 2,
  },
  cellLabel: {
    fontSize: 10,
    fontFamily: 'Manrope_700Bold',
    color: '#8F98A6',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  cellValue: {
    fontSize: 13.5,
    fontFamily: 'Manrope_700Bold',
    color: '#111418',
  },
  tearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 22,
  },
  notchLeft: {
    width: 14,
    height: 22,
    borderTopRightRadius: 11,
    borderBottomRightRadius: 11,
    backgroundColor: '#F5F6F8',
    marginLeft: -2,
  },
  dashedLine: {
    flex: 1,
    borderBottomWidth: 1.5,
    borderBottomColor: '#DCE0E6',
    borderStyle: 'dashed',
    marginHorizontal: 6,
  },
  notchRight: {
    width: 14,
    height: 22,
    borderTopLeftRadius: 11,
    borderBottomLeftRadius: 11,
    backgroundColor: '#F5F6F8',
    marginRight: -2,
  },
  qrFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  qrBox: {
    width: 84,
    height: 84,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalLabel: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: '#646E7D',
  },
  totalAmount: {
    fontSize: 21,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#111418',
    fontVariant: ['tabular-nums'],
  },
  qrHint: {
    fontSize: 11,
    fontFamily: 'Manrope_500Medium',
    color: '#646E7D',
    lineHeight: 15,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  secondaryBtn: {
    flex: 0.44,
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#DCE0E6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnDark: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.16)',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: '#111418',
  },
  primaryBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#FFFFFF',
  },
});
