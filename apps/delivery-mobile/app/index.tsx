import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Locale } from '@milk/contracts';
import { t } from '@milk/i18n';
import { clearRiderTokens, getRiderAccessToken, riderApi, saveRiderTokens } from '../src/api';
import { countPendingOfflineOps, enqueueOfflineOp } from '../src/storage/offlineQueue';

type RiderRun = Awaited<ReturnType<typeof riderApi.getRiderRoutesToday>>['data']['runs'][number];
type RiderStop = RiderRun['stops'][number];

export default function RiderHomeScreen() {
  const [locale, setLocale] = useState<Locale>('en');
  const [identifier, setIdentifier] = useState('rider1@pilot.example');
  const [password, setPassword] = useState('PilotDev!2026');
  const [riderName, setRiderName] = useState<string | null>(null);
  const [runs, setRuns] = useState<RiderRun[]>([]);
  const [pendingOps, setPendingOps] = useState(0);
  const [bottleCountInput, setBottleCountInput] = useState<Record<string, string>>({});
  const [cashAmountInput, setCashAmountInput] = useState<Record<string, string>>({});
  const [failReasonInput, setFailReasonInput] = useState<Record<string, string>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    const token = await getRiderAccessToken();
    if (!token) return;
    try {
      const me = await riderApi.getMe();
      setRiderName(me.data.name ?? me.data.phoneE164);
      const res = await riderApi.getRiderRoutesToday();
      setRuns(res.data.runs ?? []);
    } catch {
      // Offline or expired token: retain loaded runs safely
    }
  }, []);

  useEffect(() => {
    countPendingOfflineOps().then(setPendingOps).catch(() => setPendingOps(0));
    loadRuns().catch(() => null);
  }, [loadRuns]);

  async function handleLogin() {
    setError(null);
    try {
      const res = await riderApi.staffLogin({ identifier, password });
      await saveRiderTokens(res.data.accessToken, res.data.refreshToken);
      setRiderName(res.data.user.name ?? res.data.user.phoneE164);
      await loadRuns();
    } catch {
      setError(t(locale, 'error.unauthorized'));
    }
  }

  async function submitStopConfirmation(
    stop: RiderStop,
    manifestVersion: number,
    mode: 'DELIVERED' | 'PARTIAL' | 'FAILED'
  ) {
    setStatusNotice(null);
    const opId = `op-del-${stop.deliveryId}-${Date.now()}`;
    const deviceAt = new Date().toISOString();
    const note = failReasonInput[stop.deliveryId]?.trim() || (mode === 'FAILED' ? 'Customer unavailable' : undefined);
    const payload = {
      manifestVersion,
      status: mode,
      notes: note,
      items: stop.items.map((i) => ({
        orderItemId: i.orderItemId,
        deliveredQty: mode === 'DELIVERED' ? i.requestedQty : mode === 'PARTIAL' ? Math.max(0, i.requestedQty - 1) : 0,
        failedQty: mode === 'DELIVERED' ? 0 : mode === 'PARTIAL' ? Math.min(1, i.requestedQty) : i.requestedQty,
        reason: note,
      })),
    };

    try {
      await riderApi.confirmDeliveryStop(stop.deliveryId, {
        operationId: opId,
        deviceAt,
        ...payload,
      });
      setStatusNotice(`Stop #${stop.stopSequence} marked ${mode}.`);
      await loadRuns();
    } catch {
      await enqueueOfflineOp({
        operationId: opId,
        eventType: 'CONFIRM_DELIVERY',
        payloadJson: JSON.stringify({ deliveryId: stop.deliveryId, ...payload }),
        deviceAt,
      });
      setPendingOps(await countPendingOfflineOps());
      setStatusNotice(`Offline queued delivery (${mode}) for Stop #${stop.stopSequence}.`);
    }
  }

  async function logBottleReturn(stop: RiderStop) {
    const firstVariantId = stop.items[0]?.variantId;
    if (!firstVariantId) return;
    const qty = Math.max(1, Number(bottleCountInput[stop.deliveryId] ?? '1'));
    const opId = `op-bot-${stop.deliveryId}-${Date.now()}`;
    const deviceAt = new Date().toISOString();
    const payload = { variantId: firstVariantId, qtyDelta: qty };

    try {
      const res = await riderApi.syncRiderOperations([
        { operationId: opId, eventType: 'BOTTLE_RETURN', deliveryId: stop.deliveryId, deviceAt, payload },
      ]);
      const outcome = res.data.results[0]?.status ?? 'APPLIED';
      setStatusNotice(`Bottle return (${qty}) synced: ${outcome}`);
    } catch {
      await enqueueOfflineOp({
        operationId: opId,
        eventType: 'BOTTLE_RETURN',
        payloadJson: JSON.stringify({ deliveryId: stop.deliveryId, ...payload }),
        deviceAt,
      });
      setPendingOps(await countPendingOfflineOps());
      setStatusNotice(`Queued offline bottle return (${qty}) for Stop #${stop.stopSequence}.`);
    }
  }

  async function logCashCollection(stop: RiderStop) {
    const rupees = Math.max(1, Number(cashAmountInput[stop.deliveryId] ?? '100'));
    const amountPaise = String(Math.round(rupees * 100));
    const receiptNo = `RCPT-${Date.now().toString().slice(-6)}`;
    const opId = `op-cash-${stop.deliveryId}-${Date.now()}`;
    const deviceAt = new Date().toISOString();
    const payload = { amountPaise, receiptNo };

    try {
      const res = await riderApi.syncRiderOperations([
        { operationId: opId, eventType: 'CASH_COLLECTION', deliveryId: stop.deliveryId, deviceAt, payload },
      ]);
      const outcome = res.data.results[0]?.status ?? 'APPLIED';
      setStatusNotice(`Cash ₹${rupees} (${receiptNo}) synced: ${outcome}`);
    } catch {
      await enqueueOfflineOp({
        operationId: opId,
        eventType: 'CASH_COLLECTION',
        payloadJson: JSON.stringify({ deliveryId: stop.deliveryId, ...payload }),
        deviceAt,
      });
      setPendingOps(await countPendingOfflineOps());
      setStatusNotice(`Queued offline cash ₹${rupees} (${receiptNo}).`);
    }
  }

  async function handleLogout() {
    await clearRiderTokens();
    setRiderName(null);
    setRuns([]);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroHeader}>
        <Text style={styles.heroEyebrow}>RIDER DISPATCH · CHENNAI HUB</Text>
        <Text style={styles.heroTitle}>{t(locale, 'rider.title')}</Text>
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineText}>{t(locale, 'rider.offlineReady', { count: pendingOps })}</Text>
        </View>
      </View>

      <View style={styles.langRow}>
        {(['en', 'ta', 'ml'] as const).map((loc) => (
          <Pressable
            key={loc}
            onPress={() => setLocale(loc)}
            style={[styles.langPill, locale === loc && styles.langPillActive]}
          >
            <Text style={[styles.langText, locale === loc && styles.langTextActive]}>
              {loc === 'en' ? 'EN' : loc === 'ta' ? 'தமிழ்' : 'മലയാളം'}
            </Text>
          </Pressable>
        ))}
      </View>

      {statusNotice && (
        <View style={styles.noticeBanner}>
          <Text style={styles.noticeText}>{statusNotice}</Text>
        </View>
      )}

      {!riderName ? (
        <View style={styles.card}>
          <Text style={styles.heading}>{t(locale, 'auth.staffTitle')}</Text>
          <TextInput value={identifier} onChangeText={setIdentifier} style={styles.input} placeholder="Staff ID / Email" />
          <TextInput value={password} onChangeText={setPassword} secureTextEntry style={styles.input} placeholder="Password" />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <Pressable onPress={handleLogin} style={styles.button}>
            <Text style={styles.buttonText}>{t(locale, 'action.login')}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.heading}>
              {t(locale, 'rider.todaysRoute')} · {riderName}
            </Text>
            <Pressable onPress={loadRuns} style={styles.refreshMini}>
              <Text style={styles.refreshMiniText}>{t(locale, 'action.retry')}</Text>
            </Pressable>
          </View>

          {runs.length === 0 ? (
            <Text style={styles.stopSub}>No active route runs assigned for today.</Text>
          ) : (
            runs.map((run) => (
              <View key={run.id} style={styles.runCard}>
                <Text style={styles.runTitle}>
                  {run.runNo} · {run.routeName} ({run.state} · v{run.manifestVersion})
                </Text>
                {run.stops.map((stop) => (
                  <View key={stop.deliveryId} style={styles.stopBox}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.stopTitle}>
                        #{stop.stopSequence} {stop.customerName}
                      </Text>
                      <Text style={styles.stateBadge}>{stop.state}</Text>
                    </View>
                    <Text style={styles.stopSub}>
                      {stop.orderNo} · {stop.addressLine1} · {stop.pin}
                    </Text>
                    {stop.items.map((item) => (
                      <Text key={item.orderItemId} style={styles.itemLine}>
                        • {item.sku}: Req {item.requestedQty} / Del {item.deliveredQty}
                      </Text>
                    ))}

                    <View style={styles.actionsRow}>
                      <Pressable
                        onPress={() => submitStopConfirmation(stop, run.manifestVersion, 'DELIVERED')}
                        style={styles.confirmBtn}
                      >
                        <Text style={styles.confirmText}>Delivered</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => submitStopConfirmation(stop, run.manifestVersion, 'PARTIAL')}
                        style={styles.warnBtn}
                      >
                        <Text style={styles.warnText}>Partial</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => submitStopConfirmation(stop, run.manifestVersion, 'FAILED')}
                        style={styles.failBtn}
                      >
                        <Text style={styles.failText}>Failed</Text>
                      </Pressable>
                    </View>

                    <TextInput
                      value={failReasonInput[stop.deliveryId] ?? ''}
                      onChangeText={(txt) => setFailReasonInput((p) => ({ ...p, [stop.deliveryId]: txt }))}
                      placeholder="Optional note / failure reason"
                      style={styles.miniInput}
                    />

                    <View style={styles.actionsRow}>
                      <TextInput
                        value={bottleCountInput[stop.deliveryId] ?? '1'}
                        onChangeText={(txt) => setBottleCountInput((p) => ({ ...p, [stop.deliveryId]: txt }))}
                        keyboardType="number-pad"
                        style={[styles.miniInput, styles.flexHalf]}
                        placeholder="Bottles"
                      />
                      <Pressable onPress={() => logBottleReturn(stop)} style={styles.secondaryBtn}>
                        <Text style={styles.secondaryText}>+ Bottle Return</Text>
                      </Pressable>
                    </View>

                    <View style={styles.actionsRow}>
                      <TextInput
                        value={cashAmountInput[stop.deliveryId] ?? '100'}
                        onChangeText={(txt) => setCashAmountInput((p) => ({ ...p, [stop.deliveryId]: txt }))}
                        keyboardType="number-pad"
                        style={[styles.miniInput, styles.flexHalf]}
                        placeholder="₹ Cash"
                      />
                      <Pressable onPress={() => logCashCollection(stop)} style={styles.secondaryBtn}>
                        <Text style={styles.secondaryText}>+ Cash Receipt</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            ))
          )}

          <Pressable onPress={handleLogout} style={styles.outlineButton}>
            <Text style={styles.outlineText}>{t(locale, 'action.logout')}</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 14 },
  heroHeader: { backgroundColor: '#286344', borderRadius: 20, padding: 18, gap: 8 },
  heroEyebrow: { color: '#F5C66B', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  offlineBanner: { borderRadius: 12, backgroundColor: '#F5C66B', padding: 10 },
  offlineText: { fontSize: 12, fontWeight: '700', color: '#20352B' },
  noticeBanner: { borderRadius: 12, backgroundColor: '#EEF5EE', padding: 12, borderWidth: 1, borderColor: '#286344' },
  noticeText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: { minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: '#286344', backgroundColor: '#FFFFFF' },
  langPillActive: { backgroundColor: '#286344' },
  langText: { color: '#20352B', fontWeight: '600', fontSize: 13 },
  langTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heading: { fontSize: 17, fontWeight: '700', color: '#286344', flex: 1 },
  refreshMini: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#286344' },
  refreshMiniText: { fontSize: 11, fontWeight: '700', color: '#286344' },
  runCard: { backgroundColor: '#F7FAF4', borderRadius: 14, padding: 12, gap: 8 },
  runTitle: { fontSize: 14, fontWeight: '700', color: '#286344' },
  stopBox: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, gap: 8 },
  stopTitle: { fontSize: 13, fontWeight: '700', color: '#20352B' },
  stateBadge: { backgroundColor: '#EEF5EE', color: '#286344', fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  stopSub: { fontSize: 12, color: '#20352B' },
  itemLine: { fontSize: 12, color: '#286344', fontWeight: '600' },
  actionsRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  confirmBtn: { flex: 1, backgroundColor: '#286344', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  confirmText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  warnBtn: { flex: 1, backgroundColor: '#FEF3C7', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  warnText: { color: '#92400E', fontWeight: '700', fontSize: 12 },
  failBtn: { flex: 1, backgroundColor: '#FEE2E2', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  failText: { color: '#991B1B', fontWeight: '700', fontSize: 12 },
  secondaryBtn: { flex: 1, borderWidth: 1, borderColor: '#286344', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  secondaryText: { color: '#286344', fontWeight: '700', fontSize: 11 },
  miniInput: { minHeight: 38, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 10, fontSize: 12, backgroundColor: '#FFFFFF' },
  flexHalf: { flex: 1 },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#8DBF67', borderRadius: 12, paddingHorizontal: 12, backgroundColor: '#FFFFFF' },
  button: { minHeight: 48, borderRadius: 12, backgroundColor: '#286344', justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '700' },
  outlineButton: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: '#286344', justifyContent: 'center', alignItems: 'center' },
  outlineText: { color: '#286344', fontWeight: '600' },
  errorText: { fontSize: 13, color: '#B91C1C' },
});
