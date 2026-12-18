import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Reanimated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo';
import type {
  ExpoSpeechRecognitionErrorEvent,
  ExpoSpeechRecognitionOptions,
  ExpoSpeechRecognitionResultEvent,
} from 'expo-speech-recognition';
import { triggerImpactHaptic, triggerSelectionHaptic } from '../lib/haptics';
import { useResponsive } from '../lib/responsive';

interface NativeEventSubscription {
  remove: () => void;
}

interface OptionalSpeechNativeModule {
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (options: ExpoSpeechRecognitionOptions) => void;
  stop: () => void;
  abort: () => void;
  addListener: (eventName: string, listener: (event: unknown) => void) => NativeEventSubscription;
}

// Safely resolve native ExpoSpeechRecognition without crashing in Expo Go / unsupported hosts
function getOptionalSpeechModule(): OptionalSpeechNativeModule | null {
  try {
    return requireOptionalNativeModule<OptionalSpeechNativeModule>('ExpoSpeechRecognition');
  } catch {
    return null;
  }
}

const RING_COLORS = [
  'rgba(99, 102, 241, 0.34)',
  'rgba(139, 92, 246, 0.28)',
  'rgba(56, 189, 248, 0.24)',
  'rgba(79, 70, 229, 0.18)',
] as const;

const BAR_WEIGHTS = [0.55, 0.9, 1.0, 0.85, 0.5] as const;

const QUICK_FALLBACK_PHRASES = [
  'Cheapest flight COK to BLR',
  'Avengers & Mayan IMAX tonight',
  'Airport cab from MG Road',
];

function VoiceRippleRing({
  index,
  voiceLevel,
  listening,
  reduceMotion,
  baseSize,
}: {
  index: number;
  voiceLevel: SharedValue<number>;
  listening: boolean;
  reduceMotion: boolean;
  baseSize: number;
}) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (!listening || reduceMotion) {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 240 });
      return;
    }

    pulse.value = 0;
    pulse.value = withDelay(
      index * 420,
      withRepeat(
        withTiming(1, {
          duration: 1800,
          easing: Easing.out(Easing.cubic),
        }),
        -1,
        false,
      ),
    );

    return () => {
      cancelAnimation(pulse);
    };
  }, [listening, reduceMotion, index, pulse]);

  const ringStyle = useAnimatedStyle(() => {
    const energy = voiceLevel.value;
    const minExpansion = 1.05 + pulse.value * 0.48;
    const voiceExpansion = energy * (0.45 + pulse.value * 1.15);
    const scale = minExpansion + voiceExpansion;
    const fadeOut = 1 - pulse.value;
    const opacity = fadeOut * (0.24 + energy * 0.72);
    return {
      opacity: Math.max(0, Math.min(0.95, opacity)),
      transform: [{ scale }],
    };
  });

  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        styles.rippleRing,
        {
          width: baseSize,
          height: baseSize,
          borderRadius: baseSize / 2,
          borderColor: RING_COLORS[index % RING_COLORS.length],
          backgroundColor: RING_COLORS[index % RING_COLORS.length],
        },
        ringStyle,
      ]}
    />
  );
}

function VoiceEqualizerBar({
  weight,
  index,
  voiceLevel,
  listening,
}: {
  weight: number;
  index: number;
  voiceLevel: SharedValue<number>;
  listening: boolean;
}) {
  const idleWave = useSharedValue(0.25);

  useEffect(() => {
    if (!listening) {
      cancelAnimation(idleWave);
      idleWave.value = withTiming(0.22, { duration: 200 });
      return;
    }
    idleWave.value = withDelay(
      index * 95,
      withRepeat(
        withSequence(
          withTiming(0.45, { duration: 420, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.2, { duration: 420, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      ),
    );
    return () => {
      cancelAnimation(idleWave);
    };
  }, [listening, index, idleWave]);

  const barStyle = useAnimatedStyle(() => {
    const level = Math.max(idleWave.value, voiceLevel.value * weight + 0.14);
    const height = interpolate(Math.min(1, level), [0, 1], [6, 30]);
    return { height };
  });

  return <Reanimated.View style={[styles.eqBar, barStyle]} />;
}

/**
 * Real Native Speech-to-Text Listening Sheet powered by ExpoSpeechRecognition (when compiled in
 * native APK / dev client) with live voice-amplitude-reactive concentric ripple waves.
 * Degrades cleanly without crashing when opened inside Expo Go.
 */
export function VoiceRippleSheet({
  visible,
  city,
  onClose,
  onSubmitTranscript,
}: {
  visible: boolean;
  city: string;
  onClose: () => void;
  onSubmitTranscript: (transcript: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const { gutter, rs, rf } = useResponsive();
  const speechModRef = useRef<OptionalSpeechNativeModule | null>(getOptionalSpeechModule());
  const hasNativeSpeech = speechModRef.current !== null;

  const [reduceMotion, setReduceMotion] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const cancelledRef = useRef(false);
  const deliveredRef = useRef(false);
  const latestTranscriptRef = useRef('');

  const voiceLevel = useSharedValue(0);
  const orbPulse = useSharedValue(1);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => {
        /* ignore */
      });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  const stopSession = useCallback(
    (abort = false) => {
      const mod = speechModRef.current;
      if (mod) {
        try {
          if (abort) {
            mod.abort();
          } else {
            mod.stop();
          }
        } catch {
          /* ignore */
        }
      }
      setListening(false);
      setSpeaking(false);
      voiceLevel.value = withTiming(0, { duration: 160 });
      orbPulse.value = withTiming(1, { duration: 180 });
    },
    [voiceLevel, orbPulse],
  );

  // Register native ExpoSpeechRecognition event listeners ONLY when native module exists & sheet is visible
  useEffect(() => {
    const mod = speechModRef.current;
    if (!visible || !mod) return;

    const subs: NativeEventSubscription[] = [
      mod.addListener('start', () => {
        setListening(true);
        setErrorMsg(null);
      }),
      mod.addListener('volumechange', (rawEvent) => {
        const event = rawEvent as { value?: number } | null;
        const raw = typeof event?.value === 'number' ? event.value : -2;
        const normalized = Math.max(0, Math.min(1, (raw - 0.2) / 7.5));
        setSpeaking(normalized > 0.14);
        voiceLevel.value = withTiming(normalized, {
          duration: 70,
          easing: Easing.out(Easing.quad),
        });
        orbPulse.value = withTiming(1 + normalized * 0.16, {
          duration: 80,
          easing: Easing.out(Easing.quad),
        });
      }),
      mod.addListener('result', (rawEvent) => {
        if (cancelledRef.current) return;
        const event = rawEvent as ExpoSpeechRecognitionResultEvent | null;
        const nextText = (event?.results?.[0]?.transcript || '').trim();
        if (nextText) {
          latestTranscriptRef.current = nextText;
          setTranscript(nextText);
        }
        if (event?.isFinal && nextText && !deliveredRef.current) {
          deliveredRef.current = true;
          setListening(false);
          setSpeaking(false);
          voiceLevel.value = withTiming(0, { duration: 150 });
          onSubmitTranscript(nextText);
        }
      }),
      mod.addListener('end', () => {
        setListening(false);
        setSpeaking(false);
        voiceLevel.value = withTiming(0, { duration: 180 });
        orbPulse.value = withTiming(1, { duration: 180 });

        const finalText = latestTranscriptRef.current.trim();
        if (!cancelledRef.current && !deliveredRef.current && finalText.length > 0) {
          deliveredRef.current = true;
          onSubmitTranscript(finalText);
        }
      }),
      mod.addListener('error', (rawEvent) => {
        if (cancelledRef.current) return;
        const event = rawEvent as ExpoSpeechRecognitionErrorEvent | null;
        setListening(false);
        setSpeaking(false);
        voiceLevel.value = withTiming(0, { duration: 150 });

        if (event?.error === 'aborted') return;
        if (event?.error === 'no-speech' || event?.error === 'speech-timeout') {
          setErrorMsg('No speech detected. Tap the microphone to try again.');
        } else if (event?.error === 'not-allowed') {
          setErrorMsg('Microphone permission denied. Enable mic access in device settings.');
        } else if (event?.error === 'network') {
          setErrorMsg('Network issue while transcribing speech. Please try again.');
        } else {
          setErrorMsg(event?.message || 'Speech recognition paused. Tap the microphone to retry.');
        }
      }),
    ];

    return () => {
      for (const s of subs) {
        try {
          s.remove();
        } catch {
          /* ignore */
        }
      }
    };
  }, [visible, onSubmitTranscript, voiceLevel, orbPulse]);

  const startListening = useCallback(async () => {
    setErrorMsg(null);
    setTranscript('');
    latestTranscriptRef.current = '';
    cancelledRef.current = false;
    deliveredRef.current = false;

    const mod = speechModRef.current;
    if (!mod) {
      setErrorMsg(
        'Live microphone Speech-to-Text requires the Sutra Android APK (sutra-testing.apk) or a dev build — Expo Go does not bundle custom speech modules.',
      );
      return;
    }

    try {
      const available = mod.isRecognitionAvailable();
      if (!available) {
        setErrorMsg('Speech recognition service is not available on this device.');
        return;
      }

      const perm = await mod.requestPermissionsAsync();
      if (!perm.granted) {
        setErrorMsg('Microphone permission is required for live voice input.');
        return;
      }

      triggerImpactHaptic('light');
      mod.start({
        lang: 'en-IN',
        interimResults: true,
        addsPunctuation: true,
        contextualStrings: [
          'Kochi',
          'Bengaluru',
          'IndiGo',
          'Akasa Air',
          'Air India',
          'Cochin Airport',
          'LuLu Mall',
          'Avengers Doomsday',
          'Mayan',
          'Athimanoharam',
          'biryani',
          'Kochi Metro',
        ],
        volumeChangeEventOptions: {
          enabled: true,
          intervalMillis: 60,
        },
      });
    } catch (e) {
      setListening(false);
      setErrorMsg(
        e instanceof Error ? e.message : 'Unable to start microphone recognition right now.',
      );
    }
  }, []);

  useEffect(() => {
    if (visible) {
      void startListening();
    } else {
      cancelledRef.current = true;
      stopSession(true);
    }
    return () => {
      if (visible) {
        cancelledRef.current = true;
        stopSession(true);
      }
    };
  }, [visible, startListening, stopSession]);

  const orbStyle = useAnimatedStyle(() => ({
    transform: [{ scale: orbPulse.value }],
  }));

  const orbSize = rs(86);

  function handleSendNow() {
    const clean = transcript.trim();
    if (!clean) return;
    triggerImpactHaptic('medium');
    deliveredRef.current = true;
    stopSession(false);
    onSubmitTranscript(clean);
  }

  function handleCancel() {
    triggerSelectionHaptic();
    cancelledRef.current = true;
    stopSession(true);
    onClose();
  }

  function handleToggleMic() {
    triggerSelectionHaptic();
    if (!hasNativeSpeech) return;
    if (listening) {
      stopSession(false);
    } else {
      void startListening();
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleCancel}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleCancel} />
        <LinearGradient
          colors={['#FFFFFF', '#F7F8FD', '#EEF1FB']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[
            styles.sheet,
            {
              paddingHorizontal: gutter + 4,
              paddingBottom: Math.max(insets.bottom, 18) + 8,
            },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.statusHeader}>
            <Text style={[styles.statusTitle, { fontSize: rf(15.5) }]}>
              {listening
                ? speaking
                  ? 'Listening to you...'
                  : 'Listening — speak now'
                : !hasNativeSpeech
                  ? 'Install Sutra APK for live voice'
                  : errorMsg
                    ? 'Voice input paused'
                    : 'Tap microphone to speak'}
            </Text>
            <Text style={[styles.statusSub, { fontSize: rf(11.5) }]}>
              Live Speech-to-Text • {city}
            </Text>
          </View>

          {/* Live Transcript Display */}
          <View style={styles.transcriptBox}>
            {transcript ? (
              <Text style={[styles.transcriptText, { fontSize: rf(17), lineHeight: rf(24) }]}>
                {transcript}
              </Text>
            ) : errorMsg ? (
              <Text style={[styles.errorText, { fontSize: rf(12.5), lineHeight: rf(18.5) }]}>
                {errorMsg}
              </Text>
            ) : (
              <Text style={[styles.placeholderText, { fontSize: rf(14.5), lineHeight: rf(21) }]}>
                Try saying &ldquo;Cheapest flight from Kochi to Bengaluru&rdquo; or &ldquo;Book Avengers IMAX tonight&rdquo;
              </Text>
            )}
          </View>

          {/* Real Voice-Amplitude-Reactive Ripple Stage */}
          <View style={[styles.rippleStage, { height: rs(176) }]}>
            {[0, 1, 2, 3].map((idx) => (
              <VoiceRippleRing
                key={idx}
                index={idx}
                voiceLevel={voiceLevel}
                listening={listening}
                reduceMotion={reduceMotion}
                baseSize={orbSize}
              />
            ))}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={listening ? 'Stop listening' : 'Start listening'}
              onPress={handleToggleMic}
            >
              <Reanimated.View style={orbStyle}>
                <LinearGradient
                  colors={listening ? ['#111827', '#312E81', '#4F46E5'] : ['#1E293B', '#334155']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.centerOrb,
                    { width: orbSize, height: orbSize, borderRadius: orbSize / 2 },
                  ]}
                >
                  {listening ? (
                    <View style={styles.eqRow}>
                      {BAR_WEIGHTS.map((w, idx) => (
                        <VoiceEqualizerBar
                          key={idx}
                          weight={w}
                          index={idx}
                          voiceLevel={voiceLevel}
                          listening={listening}
                        />
                      ))}
                    </View>
                  ) : (
                    <Ionicons
                      name={hasNativeSpeech ? 'mic' : 'mic-off-outline'}
                      size={rs(28)}
                      color="#FFFFFF"
                    />
                  )}
                </LinearGradient>
              </Reanimated.View>
            </Pressable>
          </View>

          {/* Quick tap prompts when running in Expo Go without native STT */}
          {!hasNativeSpeech && (
            <View style={styles.fallbackWrap}>
              {QUICK_FALLBACK_PHRASES.map((phrase) => (
                <Pressable
                  key={phrase}
                  onPress={() => {
                    triggerSelectionHaptic();
                    onSubmitTranscript(phrase);
                  }}
                  style={({ pressed }) => [styles.fallbackPill, pressed && { opacity: 0.78 }]}
                >
                  <Text style={[styles.fallbackPillText, { fontSize: rf(11.5) }]}>{phrase}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Clean Bottom Controls */}
          <View style={styles.controlsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel voice input"
              onPress={handleCancel}
              style={({ pressed }) => [styles.ctrlBtn, pressed && { opacity: 0.78 }]}
            >
              <Ionicons name="close" size={21} color="#111827" />
            </Pressable>

            <Text style={[styles.hintLabel, { fontSize: rf(11.5) }]}>
              {!hasNativeSpeech
                ? 'Tap a prompt above or close'
                : listening
                  ? 'Tap orb to stop'
                  : 'Tap orb to speak again'}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send spoken message"
              disabled={!transcript.trim()}
              onPress={handleSendNow}
              style={({ pressed }) => [
                styles.sendCtrlBtn,
                !transcript.trim() && styles.sendCtrlDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    gap: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 4,
  },
  statusHeader: {
    alignItems: 'center',
    gap: 2,
  },
  statusTitle: {
    color: '#0F172A',
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.25,
  },
  statusSub: {
    color: '#64748B',
    fontFamily: 'Manrope_600SemiBold',
  },
  transcriptBox: {
    minHeight: 68,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  transcriptText: {
    color: '#0F172A',
    fontFamily: 'Manrope_700Bold',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  placeholderText: {
    color: '#64748B',
    fontFamily: 'Manrope_500Medium',
    textAlign: 'center',
  },
  errorText: {
    color: '#475569',
    fontFamily: 'Manrope_600SemiBold',
    textAlign: 'center',
  },
  rippleStage: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  rippleRing: {
    position: 'absolute',
    borderWidth: 1.5,
  },
  centerOrb: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
  },
  eqBar: {
    width: 4.5,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  fallbackWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
  },
  fallbackPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE2EC',
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  fallbackPillText: {
    color: '#1E293B',
    fontFamily: 'Manrope_700Bold',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  ctrlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintLabel: {
    color: '#64748B',
    fontFamily: 'Manrope_600SemiBold',
  },
  sendCtrlBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendCtrlDisabled: {
    backgroundColor: '#CBD5E1',
  },
});
