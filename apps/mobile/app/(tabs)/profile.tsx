import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radii, spacing } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import { useSessionStore } from '../../src/store/session.store';
import { PrimaryButton } from '../../src/components/MobilePrimitives';

export default function MobileProfileScreen() {
  const { user, setSession, clearSession } = useSessionStore();
  const [phone, setPhone] = useState('+919876543210');
  const [otp, setOtp] = useState('123456');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [msg, setMsg] = useState<string | null>(null);

  async function requestOtp() {
    setMsg(null);
    try {
      const res = await mobileApiRequest<{ sandboxHint?: string }>('/auth/otp/request', {
        method: 'POST',
        body: { phoneE164: phone },
      });
      setStep('otp');
      setMsg(res.sandboxHint || 'OTP sent');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    }
  }

  async function verifyOtp() {
    setMsg(null);
    try {
      const res = await mobileApiRequest<{
        accessToken: string;
        user: { id: string; phoneE164: string; displayName: string; role: string };
      }>('/auth/otp/verify', {
        method: 'POST',
        body: { phoneE164: phone, otpCode: otp, deviceId: 'expo-mobile' },
      });
      setSession(res.accessToken, res.user);
      setStep('phone');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Invalid OTP');
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {user ? (
        <View style={styles.card}>
          <Text style={styles.title}>{user.displayName}</Text>
          <Text style={styles.sub}>{user.phoneE164} • {user.role}</Text>
          <PrimaryButton label="Sign out" onPress={clearSession} />
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>Sign in with Mobile OTP</Text>
          <TextInput
            accessibilityLabel="Indian mobile number"
            value={phone}
            onChangeText={setPhone}
            style={styles.input}
          />
          {step === 'otp' && (
            <TextInput
              accessibilityLabel="Six digit OTP"
              value={otp}
              onChangeText={setOtp}
              maxLength={6}
              style={styles.input}
            />
          )}
          {msg && <Text style={styles.sub}>{msg}</Text>}
          <PrimaryButton
            label={step === 'phone' ? 'Send OTP' : 'Verify OTP & Sign In'}
            onPress={step === 'phone' ? requestOtp : verifyOtp}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing[4] },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing[5],
    gap: spacing[3],
  },
  title: { fontSize: 18, fontWeight: '800', color: colors.neutral[900] },
  sub: { fontSize: 13, color: colors.neutral[600] },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    borderRadius: radii.md,
    paddingHorizontal: spacing[3],
    backgroundColor: colors.neutral[50],
  },
});
