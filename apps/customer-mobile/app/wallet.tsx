import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatInrPaise, t } from '@milk/i18n';
import { customerApi, getAccessToken } from '../src/api';

export default function WalletTab() {
  const [balancePaise, setBalancePaise] = useState('0');
  const [ledger, setLedger] = useState<Array<{ id: string; type: string; deltaBalance: string; createdAt: string }>>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    const res = await customerApi.getWallet();
    setBalancePaise(res.data.balancePaise);
    setLedger(res.data.ledger ?? []);
  }, []);

  useEffect(() => {
    loadWallet().catch(() => null);
  }, [loadWallet]);

  async function handleTopUpIntent(amountPaise: number) {
    setNotice(null);
    const token = await getAccessToken();
    if (!token) {
      setNotice('Sign in on Profile tab to initiate wallet recharge.');
      return;
    }
    try {
      const intent = await customerApi.createPaymentIntent({ amountPaise });
      setNotice(`Payment intent ${intent.data.providerOrderId} created (${intent.data.provider}).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to start recharge.');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>{t('en', 'nav.wallet')}</Text>
        <Text style={styles.balanceValue}>{formatInrPaise(balancePaise, 'en')}</Text>
      </View>

      <View style={styles.topUpRow}>
        <Pressable onPress={() => handleTopUpIntent(50000)} style={styles.topUpBtn}>
          <Text style={styles.topUpText}>+ Add ₹500</Text>
        </Pressable>
        <Pressable onPress={() => handleTopUpIntent(100000)} style={styles.topUpBtn}>
          <Text style={styles.topUpText}>+ Add ₹1,000</Text>
        </Pressable>
      </View>

      {notice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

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
  topUpRow: { flexDirection: 'row', gap: 10 },
  topUpBtn: { flex: 1, backgroundColor: '#286344', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  topUpText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  noticeBox: { backgroundColor: '#EEF5EE', borderRadius: 12, padding: 10 },
  noticeText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  refreshBtn: { paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#286344', alignItems: 'center', backgroundColor: '#FFFFFF' },
  refreshText: { color: '#286344', fontWeight: '700', fontSize: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#FFFFFF', padding: 14, borderRadius: 14 },
  rowType: { fontWeight: '700', color: '#20352B', fontSize: 13 },
  rowAmt: { fontWeight: '700', color: '#286344', fontSize: 13 },
});
