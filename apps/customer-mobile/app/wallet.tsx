import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatInrPaise, t } from '@milk/i18n';
import { getAccessToken } from '../src/api';

const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1';

export default function WalletTab() {
  const [balancePaise, setBalancePaise] = useState('0');
  const [ledger, setLedger] = useState<Array<{ id: string; type: string; deltaBalance: string; createdAt: string }>>([]);

  const loadWallet = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    const res = await fetch(`${API_BASE}/wallet`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (res.ok && json.data) {
      setBalancePaise(json.data.balancePaise);
      setLedger(json.data.ledger ?? []);
    }
  }, []);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>{t('en', 'nav.wallet')}</Text>
        <Text style={styles.balanceValue}>{formatInrPaise(balancePaise, 'en')}</Text>
      </View>

      <Pressable onPress={loadWallet} style={styles.refreshBtn}>
        <Text style={styles.refreshText}>{t('en', 'action.retry')}</Text>
      </Pressable>

      {ledger.map((l) => (
        <View key={l.id} style={styles.row}>
          <Text style={styles.rowType}>{l.type}</Text>
          <Text style={styles.rowAmt}>{formatInrPaise(l.deltaBalance, 'en')}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 12 },
  balanceCard: { backgroundColor: '#286344', borderRadius: 18, padding: 18, gap: 4 },
  balanceLabel: { color: '#F5C66B', fontSize: 12, fontWeight: '700' },
  balanceValue: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  refreshBtn: { paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#286344', alignItems: 'center', backgroundColor: '#FFFFFF' },
  refreshText: { color: '#286344', fontWeight: '700', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#FFFFFF', padding: 14, borderRadius: 14 },
  rowType: { fontWeight: '700', color: '#20352B', fontSize: 13 },
  rowAmt: { fontWeight: '700', color: '#286344', fontSize: 13 },
});
