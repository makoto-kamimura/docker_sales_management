import { useState } from 'react';
import { FlatList, Keyboard, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button, inputStyle, listProps, PressableLink, radius, space, text } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { api } from '@/lib/api';
import { yen } from '@/lib/format';
import type { Product } from '@/lib/types';

export default function SearchScreen() {
  const [q, setQ] = useState('');
  const [semantic, setSemantic] = useState(false);
  const [results, setResults] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  async function run() {
    if (!q.trim()) return;
    Keyboard.dismiss();
    setBusy(true);
    try {
      const path = semantic
        ? `/products/search?q=${encodeURIComponent(q)}`
        : `/products?q=${encodeURIComponent(q)}`;
      setResults(await api<Product[]>(path));
    } catch {
      setResults([]);
    } finally {
      setSearched(true);
      setBusy(false);
    }
  }

  return (
    <FlatList
      {...listProps}
      data={results}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={styles.content}
      ListHeaderComponent={
        <View style={styles.form}>
          <View style={styles.searchRow}>
            <TextInput
              placeholder="例: 名刺入れ、木製、プランター"
              placeholderTextColor={palette.placeholder}
              value={q}
              onChangeText={setQ}
              onSubmitEditing={run}
              style={[inputStyle, { flex: 1 }]}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="検索するキーワード"
            />
            <Button title="検索" onPress={run} busy={busy} style={{ paddingHorizontal: space.lg }} />
          </View>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>セマンティック検索 (AI)</Text>
              <Text style={text.muted}>言葉が一致しなくても、意味の近い作品を探します</Text>
            </View>
            <Switch value={semantic} onValueChange={setSemantic} trackColor={{ true: palette.accent }} />
          </View>
        </View>
      }
      renderItem={({ item }) => (
        <PressableLink href={{ pathname: '/products/[id]', params: { id: String(item.id) } }} style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.cardTitle}>{item.name}</Text>
            {item.tags.length > 0 && <Text style={text.muted}>{item.tags.join(' · ')}</Text>}
          </View>
          <Text style={styles.price}>{yen(item.price_cents)}</Text>
        </PressableLink>
      )}
      ListEmptyComponent={
        <Text style={[text.muted, { textAlign: 'center', marginTop: space.xl }]}>
          {busy ? '検索中…' : searched ? '見つかりませんでした' : 'キーワードを入力して検索してください'}
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xl * 2, gap: space.sm },
  form: { gap: space.md, marginBottom: space.sm },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  switchLabel: { fontSize: 14, fontWeight: '600', color: palette.text },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg,
    borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line,
  },
  cardTitle: { fontSize: 16, fontWeight: '600', color: palette.text },
  price: { fontSize: 16, fontWeight: '700', color: palette.text },
});
