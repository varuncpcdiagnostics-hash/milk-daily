import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatInrPaise, t } from '@milk/i18n';
import { getAccessToken } from '../src/api';

interface OrderItem {
  id: string;
  orderNo: string;
  serviceDate: string;
  fulfillmentState: string;
  paymentState: string;
  totalPaise: string;
}

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1';

export default function OrdersTab() {
  const [orders, setOrders] = useState<OrderItem[]>([]);

  const loadOrders = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    const res = await fetch(`${API_BASE}/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (res.ok && json.data) setOrders(json.data);
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>{t('en', 'nav.orders')}</Text>
        <Pressable onPress={loadOrders} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>{t('en', 'action.retry')}</Text>
        </Pressable>
      </View>

      {orders.length === 0 ? (
        <Text style={styles.body}>No upcoming or past orders loaded yet. Sign in on Profile to sync.</Text>
      ) : (
        orders.map((o) => (
          <View key={o.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{o.orderNo}</Text>
              <Text style={styles.badge}>{o.fulfillmentState}</Text>
            </View>
            <Text style={styles.meta}>
              Delivery Date: {o.serviceDate} · Payment: {o.paymentState}
            </Text>
            <Text style={styles.price}>{formatInrPaise(o.totalPaise, 'en')}</Text>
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
  title: { fontSize: 14, fontWeight: '700', color: '#20352B' },
  badge: { backgroundColor: '#EEF5EE', color: '#286344', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  meta: { fontSize: 12, color: '#20352B' },
  price: { fontSize: 14, fontWeight: '700', color: '#286344' },
});
