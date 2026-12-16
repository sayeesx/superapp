import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radii, spacing } from '@sutra/design-system';
import { mobileApiRequest } from '../../src/lib/api';
import { ModeBadge, PrimaryButton } from '../../src/components/MobilePrimitives';

interface IntentItem {
  categoryCode: string;
  title: string;
  subtitle: string;
  mode: string;
}

export default function MobileSearchScreen() {
  const [query, setQuery] = useState('Kozhikode to Kochi');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<IntentItem[]>([]);
  const [err, setErr] = useState<string | null>(null);

  async function runSearch() {
    if (!query.trim()) return;
    setLoading(true);
    setErr(null);
    try {
      const data = await mobileApiRequest<{ routedIntents: IntentItem[] }>(
        `/search/global?q=${encodeURIComponent(query.trim())}`,
      );
      setResults(data.routedIntents);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <TextInput
        accessibilityLabel="Global search query"
        value={query}
        onChangeText={setQuery}
        placeholder="Kozhikode to Kochi, Airport taxi, Biryani..."
        style={styles.input}
      />
      <PrimaryButton label={loading ? 'Searching...' : 'Search across Sutra'} onPress={runSearch} disabled={loading} />
      {err && <Text style={styles.error}>{err}</Text>}

      {results.map((item) => (
        <View key={item.title} style={styles.card}>
          <ModeBadge mode={item.mode} />
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.sub}>{item.subtitle}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.neutral[50] },
  content: { padding: spacing[4], gap: spacing[3] },
  input: {
    minHeight: 48,
    backgroundColor: colors.neutral[0],
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    paddingHorizontal: spacing[3],
    fontSize: 15,
  },
  card: {
    backgroundColor: colors.neutral[0],
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    padding: spacing[4],
    gap: spacing[1],
  },
  title: { fontSize: 15, fontWeight: '700', color: colors.neutral[900] },
  sub: { fontSize: 13, color: colors.neutral[600] },
  error: { color: colors.semantic.dangerText, fontSize: 13 },
});
