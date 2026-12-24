import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatInrPaise, t } from '@milk/i18n';
import { customerApi, getAccessToken } from '../src/api';

function getNextEligibleDateIst(cutoffHour = 21): string {
  const istMs = Date.now() + 330 * 60 * 1000;
  const istNow = new Date(istMs);
  const addDays = istNow.getUTCHours() >= cutoffHour ? 2 : 1;
  const target = new Date(istMs + addDays * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10);
}

type SubItem = Awaited<ReturnType<typeof customerApi.getSubscriptions>>['data'][number];

export default function SubscriptionsTab() {
  const [subs, setSubs] = useState<SubItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [calendarSubId, setCalendarSubId] = useState<string | null>(null);
  const [calendarDays, setCalendarDays] = useState<Array<{ serviceDate: string; eligible: boolean; effectiveQuantity: number }>>([]);

  const loadSubs = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        setSubs([]);
        return;
      }
      const res = await customerApi.getSubscriptions();
      setSubs(res.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubs().catch(() => null);
  }, [loadSubs]);

  async function handlePauseNextDay(subId: string) {
    setNotice(null);
    const nextDate = getNextEligibleDateIst(21);
    try {
      await customerApi.pauseSubscription(subId, {
        fromDate: nextDate,
        toDate: nextDate,
        reason: 'Customer mobile quick pause',
      });
      setNotice(`Paused delivery on ${nextDate}.`);
      await loadSubs();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : t('en', 'error.cutoff', { date: nextDate, nextDate }));
    }
  }

  async function handleExtraPackTomorrow(subId: string, currentQty: number) {
    setNotice(null);
    const nextDate = getNextEligibleDateIst(21);
    try {
      const updated = await customerApi.setSubscriptionOverride(subId, nextDate, {
        quantity: Math.min(20, currentQty + 1),
        reason: 'Extra pack from mobile app',
      });
      setNotice(`Updated ${nextDate} delivery to ${updated.data.quantity} pack(s).`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : t('en', 'error.cutoff', { date: nextDate, nextDate }));
    }
  }

  async function handleToggleCalendar(subId: string) {
    if (calendarSubId === subId) {
      setCalendarSubId(null);
      return;
    }
    try {
      const res = await customerApi.getSubscriptionCalendar(subId);
      setCalendarDays(res.data.days.slice(0, 7));
      setCalendarSubId(subId);
    } catch {
      setNotice('Unable to load calendar preview.');
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.heading}>{t('en', 'nav.subscriptions')}</Text>
        <Pressable onPress={loadSubs} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>{t('en', 'action.retry')}</Text>
        </Pressable>
      </View>

      {notice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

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
            <View style={styles.actionsRow}>
              <Pressable onPress={() => handlePauseNextDay(s.id)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>{t('en', 'action.pause')}</Text>
              </Pressable>
              <Pressable onPress={() => handleExtraPackTomorrow(s.id, s.quantity)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>+1 Tomorrow</Text>
              </Pressable>
              <Pressable onPress={() => handleToggleCalendar(s.id)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryText}>Calendar</Text>
              </Pressable>
            </View>
            {calendarSubId === s.id && (
              <View style={styles.calendarRow}>
                {calendarDays.map((d) => (
                  <View key={d.serviceDate} style={[styles.calPill, !d.eligible && styles.calPillOff]}>
                    <Text style={styles.calDate}>{d.serviceDate.slice(5)}</Text>
                    <Text style={styles.calQty}>{d.eligible ? `${d.effectiveQuantity}x` : 'OFF'}</Text>
                  </View>
                ))}
              </View>
            )}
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
  noticeBox: { backgroundColor: '#EEF5EE', borderRadius: 12, padding: 10 },
  noticeText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  body: { fontSize: 14, color: '#20352B' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: '#20352B', flex: 1 },
  badge: { backgroundColor: '#EEF5EE', color: '#286344', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  meta: { fontSize: 12, color: '#20352B' },
  price: { fontSize: 14, fontWeight: '700', color: '#286344' },
  actionsRow: { flexDirection: 'row', gap: 8 },
  secondaryBtn: { flex: 1, borderWidth: 1, borderColor: '#286344', borderRadius: 10, paddingVertical: 7, alignItems: 'center' },
  secondaryText: { color: '#286344', fontWeight: '700', fontSize: 11 },
  calendarRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 },
  calPill: { backgroundColor: '#EEF5EE', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignItems: 'center' },
  calPillOff: { backgroundColor: '#FEF3C7' },
  calDate: { fontSize: 10, fontWeight: '700', color: '#20352B' },
  calQty: { fontSize: 10, color: '#286344', fontWeight: '700' },
});
