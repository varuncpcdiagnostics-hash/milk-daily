import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { t } from '@milk/i18n';
import { API_BASE_URL, clearRiderTokens, getRiderAccessToken, riderApi } from '../src/api';
import { countPendingOfflineOps } from '../src/storage/offlineQueue';

export default function RiderClosureScreen() {
  const [totalStops, setTotalStops] = useState(0);
  const [completedStops, setCompletedStops] = useState(0);
  const [failedStops, setFailedStops] = useState(0);
  const [pendingSync, setPendingSync] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setPendingSync(await countPendingOfflineOps());
    const token = await getRiderAccessToken();
    if (!token) return;
    try {
      const res = await riderApi.getRiderRoutesToday();
      const allStops = res.data.runs.flatMap((r) => r.stops);
      setTotalStops(allStops.length);
      setCompletedStops(allStops.filter((s) => s.state === 'DELIVERED' || s.state === 'PARTIAL').length);
      setFailedStops(allStops.filter((s) => s.state === 'FAILED').length);
    } catch {
      setStatusMessage('Offline mode — sync pending items before closing shift.');
    }
  }, []);

  useEffect(() => {
    loadSummary().catch(() => null);
  }, [loadSummary]);

  async function handleSignOut() {
    await clearRiderTokens();
    setStatusMessage('Signed out of Delivery Partner App.');
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>{t('en', 'rider.closure')}</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.statRow}>Backend API: {API_BASE_URL}</Text>
        <Text style={styles.statRow}>Total Stops Assigned: {totalStops}</Text>
        <Text style={styles.statRow}>Delivered / Partial: {completedStops}</Text>
        <Text style={styles.statRow}>Failed / Undelivered: {failedStops}</Text>
        <Text style={styles.statRow}>Unsynced Offline Ops: {pendingSync}</Text>
      </View>

      {statusMessage && <Text style={styles.notice}>{statusMessage}</Text>}

      <Pressable onPress={loadSummary} style={styles.primaryBtn}>
        <Text style={styles.primaryText}>Refresh Shift Summary</Text>
      </Pressable>

      <Pressable onPress={handleSignOut} style={styles.outlineBtn}>
        <Text style={styles.outlineText}>{t('en', 'action.logout')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 14 },
  heading: { fontSize: 18, fontWeight: '700', color: '#286344' },
  summaryCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, gap: 8 },
  statRow: { fontSize: 14, fontWeight: '600', color: '#20352B' },
  notice: { fontSize: 12, fontWeight: '600', color: '#286344' },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: '#286344', justifyContent: 'center', alignItems: 'center' },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  outlineBtn: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: '#286344', justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  outlineText: { color: '#286344', fontWeight: '600' },
});
