import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatInrPaise, t } from '@milk/i18n';
import { getAccessToken } from '../src/api';

interface SubItem {
  id: string;
  state: string;
  startDate: string;
  productName: string;
  sku: string;
  pricePaise: string;
  frequency: string;
  quantity: number;
}

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1';

export default function SubscriptionsTab() {
  const [subs, setSubs] = useState<SubItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSubs = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        setSubs([]);
        return;
      }
      const res = await fetch(`${API_BASE}/subscriptions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok && json.data) setSubs(json.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubs();
  }, [loadSubs]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>{t('en', 'nav.subscriptions')}</Text>
        <Pressable onPress={loadSubs} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>{t('en', 'action.retry')}</Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={styles.body}>Loading subscriptions...</Text>
      ) : subs.length === 0 ? (
        <Text style={styles.body}>Sign in on Profile tab to view or manage your active milk plans.</Text>
      ) : (
        subs.map((s) => (
          <View key={s.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{s.productName}</Text>
              <Text style={styles.badge}>{s.state}</Text>
            </View>
            <Text style={styles.meta}>
              {s.frequency} · {s.quantity} pack(s) · From {s.startDate}
            </Text>
            <Text style={styles.price}>{formatInrPaise(s.pricePaise, 'en')}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 18, fontWeight: '700', color: '#286344' },
  refreshBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#286344' },
  refreshText: { fontSize: 12, fontWeight: '600', color: '#286344' },
  body: { fontSize: 14, color: '#20352B' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: '#20352B', flex: 1 },
  badge: { backgroundColor: '#EEF5EE', color: '#286344', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  meta: { fontSize: 12, color: '#20352B' },
  price: { fontSize: 14, fontWeight: '700', color: '#286344' },
});
