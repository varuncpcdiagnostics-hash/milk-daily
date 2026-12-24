import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { t } from '@milk/i18n';
import { riderApi } from '../src/api';
import {
  listOfflineOps,
  listPendingOfflineOps,
  markOfflineOpStatus,
  type OfflineDeliveryOperation,
} from '../src/storage/offlineQueue';

export default function RiderSyncScreen() {
  const [ops, setOps] = useState<OfflineDeliveryOperation[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    const rows = await listOfflineOps(50);
    setOps(rows);
  }, []);

  useEffect(() => {
    loadQueue().catch(() => null);
  }, [loadQueue]);

  async function handleSyncNow() {
    setSyncing(true);
    setSummary(null);
    try {
      const pending = await listPendingOfflineOps();
      if (pending.length === 0) {
        setSummary('Queue is clear — no pending operations.');
        return;
      }

      const operations = pending.map((op) => {
        const parsed = JSON.parse(op.payloadJson) as Record<string, unknown>;
        const deliveryId = String(parsed.deliveryId ?? '');
        const { deliveryId: _omit, ...restPayload } = parsed;
        void _omit;
        return {
          operationId: op.operationId,
          eventType: op.eventType,
          deliveryId,
          deviceAt: op.deviceAt,
          payload: restPayload,
        };
      });

      const res = await riderApi.syncRiderOperations(operations);
      let applied = 0;
      let conflicts = 0;
      for (const item of res.data.results) {
        if (item.status === 'APPLIED' || item.status === 'IDEMPOTENT') {
          await markOfflineOpStatus(item.operationId, 'SYNCED', null);
          applied += 1;
        } else {
          await markOfflineOpStatus(item.operationId, 'CONFLICT', item.error ?? 'Conflict');
          conflicts += 1;
        }
      }
      setSummary(`Sync complete: ${applied} synced, ${conflicts} conflicts.`);
      await loadQueue();
    } catch {
      setSummary('Network unreachable — operations remain queued safely in SQLite.');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>Offline Sync Queue ({ops.filter((o) => o.status === 'PENDING').length})</Text>
        <Pressable onPress={handleSyncNow} disabled={syncing} style={styles.syncButton}>
          <Text style={styles.syncText}>{syncing ? 'Syncing...' : t('en', 'action.syncNow')}</Text>
        </Pressable>
      </View>

      {summary && (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>{summary}</Text>
        </View>
      )}

      {ops.length === 0 ? (
        <Text style={styles.emptyText}>No offline mutations queued on device.</Text>
      ) : (
        ops.map((op) => (
          <View key={op.operationId} style={styles.card}>
            <View style={styles.headerRow}>
              <Text style={styles.opTitle}>{op.eventType}</Text>
              <Text style={[styles.badge, op.status === 'CONFLICT' && styles.badgeConflict]}>{op.status}</Text>
            </View>
            <Text style={styles.meta}>ID: {op.operationId}</Text>
            <Text style={styles.meta}>Device Time: {op.deviceAt} · Attempts: {op.attempts}</Text>
            {op.lastError && <Text style={styles.errorText}>{op.lastError}</Text>}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 12 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 17, fontWeight: '700', color: '#286344' },
  syncButton: { backgroundColor: '#286344', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  syncText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  banner: { backgroundColor: '#EEF5EE', borderRadius: 12, padding: 12 },
  bannerText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  emptyText: { color: '#20352B', fontSize: 13 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, gap: 4 },
  opTitle: { fontSize: 13, fontWeight: '700', color: '#20352B' },
  badge: { backgroundColor: '#EEF5EE', color: '#286344', fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeConflict: { backgroundColor: '#FEE2E2', color: '#991B1B' },
  meta: { fontSize: 11, color: '#20352B' },
  errorText: { fontSize: 11, color: '#B91C1C', fontWeight: '600' },
});
