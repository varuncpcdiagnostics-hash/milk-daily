import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Locale, ProductDto, ServiceabilityResponse } from '@milk/contracts';
import { formatInrPaise, t } from '@milk/i18n';
import { customerApi, getAccessToken } from '../src/api';

interface BagItem {
  variantId: string;
  name: string;
  qty: number;
  pricePaise: string;
}

export default function CustomerHomeScreen() {
  const [locale, setLocale] = useState<Locale>('en');
  const [pin, setPin] = useState('600024');
  const [result, setResult] = useState<ServiceabilityResponse | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [subMode, setSubMode] = useState<'DAILY' | 'ALTERNATE' | 'MWF'>('DAILY');
  const [silentDrop, setSilentDrop] = useState(true);
  const [bag, setBag] = useState<BagItem[]>([]);
  const [payMode, setPayMode] = useState<'COD' | 'GATEWAY' | 'PREPAID'>('COD');
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    customerApi
      .getProducts({ locale })
      .then((res) => setProducts(res.data ?? []))
      .catch(() => null);
  }, [locale]);

  async function checkPin() {
    setError(null);
    try {
      const res = await customerApi.checkServiceability({ pin });
      setResult(res.data);
    } catch {
      setError(t(locale, 'error.generic'));
    }
  }

  async function handleSubscribe(variantId: string) {
    setActionNotice(null);
    const token = await getAccessToken();
    if (!token) {
      setActionNotice('Please sign in on the Profile tab first.');
      return;
    }
    try {
      const res = await customerApi.createSubscription({
        variantId,
        frequency: subMode === 'MWF' ? 'SELECTED_DAYS' : subMode,
        weekdays: subMode === 'MWF' ? [1, 3, 5] : [],
        quantity: 1,
        pin,
      });
      setActionNotice(`Subscription (${subMode}) active starting ${res.data.startDate}`);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : t(locale, 'error.validation'));
    }
  }

  function addToOneTimeBag(product: ProductDto, variantId: string, pricePaise: string) {
    setActionNotice(null);
    setBag((prev) => {
      const existing = prev.find((i) => i.variantId === variantId);
      if (existing) {
        return prev.map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(20, i.qty + 1) } : i));
      }
      return [...prev, { variantId, name: product.name, qty: 1, pricePaise }];
    });
  }

  function updateBagQty(variantId: string, nextQty: number) {
    setBag((prev) =>
      nextQty <= 0
        ? prev.filter((i) => i.variantId !== variantId)
        : prev.map((i) => (i.variantId === variantId ? { ...i, qty: Math.min(20, nextQty) } : i))
    );
  }

  async function handleCheckoutBag() {
    if (bag.length === 0) return;
    setActionNotice(null);
    const token = await getAccessToken();
    if (!token) {
      setActionNotice('Sign in on the Profile tab with OTP to place your one-time order.');
      return;
    }
    try {
      await customerApi.clearCart().catch(() => null);
      for (const item of bag) {
        await customerApi.upsertCartItem({
          variantId: item.variantId,
          qty: item.qty,
          pin,
          intent: 'ONE_TIME',
        });
      }
      const quote = await customerApi.createCheckoutQuote({});
      const confirmed = await customerApi.confirmCheckout(
        { quoteId: quote.data.quoteId, paymentMode: payMode },
        `mobile-${quote.data.quoteId}`
      );
      setBag([]);
      setActionNotice(`One-time order ${confirmed.data.orderNo} (${payMode}) scheduled for ${confirmed.data.serviceDate}!`);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : t(locale, 'error.validation'));
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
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

      {/* Radiant Hero Card */}
      <View style={styles.heroCard}>
        <Text style={styles.heroBadge}>CHENNAI PILOT · LAB TESTED 4°C COLD CHAIN</Text>
        <Text style={styles.heroTitle}>{t(locale, 'brand.name')}</Text>
        <Text style={styles.heroSubtitle}>{t(locale, 'storefront.heroTitle')}</Text>
        <View style={styles.trustChips}>
          <Text style={styles.trustChip}>✓ 21:00 IST Cutoff</Text>
          <Text style={styles.trustChip}>✓ Buy Once or Subscribe</Text>
        </View>
      </View>

      {/* One-Time Checkout Basket (No Subscription Needed) */}
      {bag.length > 0 && (
        <View style={styles.bagCard}>
          <Text style={styles.bagTitle}>One-Time Order Bag (No Subscription)</Text>
          {bag.map((item) => (
            <View key={item.variantId} style={styles.bagItemRow}>
              <Text style={styles.bagItemName}>{item.name}</Text>
              <View style={styles.qtyGroup}>
                <Pressable onPress={() => updateBagQty(item.variantId, item.qty - 1)} style={styles.qtyBtn}>
                  <Text style={styles.qtyBtnText}>-</Text>
                </Pressable>
                <Text style={styles.qtyVal}>{item.qty}</Text>
                <Pressable onPress={() => updateBagQty(item.variantId, item.qty + 1)} style={styles.qtyBtn}>
                  <Text style={styles.qtyBtnText}>+</Text>
                </Pressable>
              </View>
            </View>
          ))}
          <View style={styles.modeRow}>
            {(['COD', 'GATEWAY', 'PREPAID'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setPayMode(m)}
                style={[styles.modePill, payMode === m && styles.modePillActive]}
              >
                <Text style={[styles.modeText, payMode === m && styles.modeTextActive]}>
                  {m === 'COD' ? 'Pay on Delivery' : m === 'GATEWAY' ? 'UPI / Card' : 'Wallet'}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={handleCheckoutBag} style={styles.button}>
            <Text style={styles.buttonText}>Place One-Time Order ({payMode})</Text>
          </Pressable>
        </View>
      )}

      {/* Morning Doorstep & Schedule Benchmark Bar */}
      <View style={styles.prefCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.prefLabel}>Morning Drop Mode:</Text>
          <Pressable onPress={() => setSilentDrop((v) => !v)} style={styles.prefToggle}>
            <Text style={styles.prefToggleText}>{silentDrop ? 'Silent Bag (No Bell)' : 'Ring Doorbell'}</Text>
          </Pressable>
        </View>
        <View style={styles.modeRow}>
          {(['DAILY', 'ALTERNATE', 'MWF'] as const).map((m) => (
            <Pressable
              key={m}
              onPress={() => setSubMode(m)}
              style={[styles.modePill, subMode === m && styles.modePillActive]}
            >
              <Text style={[styles.modeText, subMode === m && styles.modeTextActive]}>
                {m === 'DAILY' ? 'Daily' : m === 'ALTERNATE' ? 'Alternate' : 'Mon/Wed/Fri'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {actionNotice && (
        <View style={styles.noticeCard}>
          <Text style={styles.noticeText}>{actionNotice}</Text>
        </View>
      )}

      {/* Serviceability Card */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t(locale, 'serviceability.title')}</Text>
        <TextInput
          value={pin}
          onChangeText={setPin}
          keyboardType="number-pad"
          maxLength={6}
          style={styles.input}
          placeholder={t(locale, 'serviceability.placeholder')}
        />
        <Pressable onPress={checkPin} style={styles.button}>
          <Text style={styles.buttonText}>{t(locale, 'action.checkPin')}</Text>
        </Pressable>
        {error && <Text style={styles.errorText}>{error}</Text>}
        {result && (
          <Text style={styles.resultText}>
            {result.serviceable
              ? t(locale, 'serviceability.available', {
                  area: result.serviceAreaName ?? '',
                  hub: result.hubName ?? '',
                  cutoff: result.cutoffLocal ?? '21:00',
                  nextDate: result.nextEligibleDate ?? '',
                })
              : t(locale, 'serviceability.unavailable', { pin })}
          </Text>
        )}
      </View>

      {/* Live Localized Catalogue */}
      <Text style={styles.sectionTitle}>{t(locale, 'storefront.productsTitle')}</Text>
      {products.map((p) => {
        const v = p.variants[0];
        return (
          <View key={p.id} style={styles.productCard}>
            <View style={styles.productRow}>
              <Text style={styles.productTitle}>{p.name}</Text>
              {v && (
                <Text style={styles.packBadge}>
                  {v.packSize} {v.unit}
                </Text>
              )}
            </View>
            <View style={styles.badgeStrip}>
              <Text style={styles.labBadge}>Lab QC Pass</Text>
              {v?.returnable && <Text style={styles.glassBadge}>Glass Bottle</Text>}
            </View>
            {v?.pricePaise && (
              <Text style={styles.priceText}>{formatInrPaise(v.pricePaise, locale)}</Text>
            )}
            {v && (
              <View style={styles.ctaRow}>
                <Pressable
                  onPress={() => addToOneTimeBag(p, v.id, v.pricePaise ?? '0')}
                  style={styles.outlineBtn}
                >
                  <Text style={styles.outlineText}>{t(locale, 'action.buyOnce')}</Text>
                </Pressable>
                <Pressable onPress={() => handleSubscribe(v.id)} style={styles.primaryMiniBtn}>
                  <Text style={styles.primaryMiniText}>{t(locale, 'action.subscribe')}</Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}

      {/* App Benchmark Card */}
      <View style={styles.compareCard}>
        <Text style={styles.compareTitle}>Why Nila Dairy vs Other Delivery Apps</Text>
        <Text style={styles.compareLine}>✓ One-time trial orders (COD/UPI) OR flexible daily plans</Text>
        <Text style={styles.compareLine}>✓ Batch-level Lactometer QC Gate before dispatch</Text>
        <Text style={styles.compareLine}>✓ Native Tamil, Malayalam & English storefront + Rider app</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F6FAF3', flexGrow: 1, gap: 14 },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: { minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: '#286344', backgroundColor: '#FFFFFF' },
  langPillActive: { backgroundColor: '#286344' },
  langText: { color: '#20352B', fontWeight: '600', fontSize: 13 },
  langTextActive: { color: '#FFFFFF' },
  heroCard: { backgroundColor: '#173E2A', borderRadius: 22, padding: 20, gap: 8, borderWidth: 1, borderColor: '#8DBF67' },
  heroBadge: { color: '#F5C66B', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroSubtitle: { fontSize: 14, color: '#EEF5EE', lineHeight: 20 },
  trustChips: { flexDirection: 'row', gap: 8, paddingTop: 4 },
  trustChip: { backgroundColor: 'rgba(255,255,255,0.16)', color: '#FFFFFF', fontSize: 11, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  bagCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, gap: 10, borderWidth: 2, borderColor: '#173E2A' },
  bagTitle: { fontSize: 14, fontWeight: '800', color: '#173E2A' },
  bagItemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bagItemName: { fontSize: 13, fontWeight: '600', color: '#20352B', flex: 1 },
  qtyGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, borderColor: '#173E2A', alignItems: 'center', justifyContent: 'center' },
  qtyBtnText: { fontWeight: '800', color: '#173E2A' },
  qtyVal: { fontWeight: '700', fontSize: 13, minWidth: 18, textAlign: 'center' },
  prefCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, gap: 10, borderWidth: 1, borderColor: '#E2ECE2' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  prefLabel: { fontSize: 12, fontWeight: '700', color: '#20352B' },
  prefToggle: { backgroundColor: '#EEF5EE', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  prefToggleText: { fontSize: 11, fontWeight: '700', color: '#173E2A' },
  modeRow: { flexDirection: 'row', gap: 8 },
  modePill: { flex: 1, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#D6E5D4', alignItems: 'center' },
  modePillActive: { backgroundColor: '#173E2A', borderColor: '#173E2A' },
  modeText: { fontSize: 11, fontWeight: '700', color: '#20352B' },
  modeTextActive: { color: '#FFFFFF' },
  noticeCard: { backgroundColor: '#EEF5EE', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#286344' },
  noticeText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: '#E2ECE2' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#173E2A' },
  input: { minHeight: 48, borderWidth: 1, borderColor: '#8DBF67', borderRadius: 12, paddingHorizontal: 12, color: '#20352B' },
  button: { minHeight: 48, borderRadius: 12, backgroundColor: '#173E2A', justifyContent: 'center', alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  resultText: { fontSize: 13, color: '#20352B', lineHeight: 19 },
  errorText: { fontSize: 13, color: '#B91C1C' },
  productCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, gap: 8, borderWidth: 1, borderColor: '#E2ECE2' },
  productRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  productTitle: { fontSize: 15, fontWeight: '700', color: '#20352B', flex: 1 },
  packBadge: { backgroundColor: '#EEF5EE', color: '#286344', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  badgeStrip: { flexDirection: 'row', gap: 6 },
  labBadge: { backgroundColor: '#EEF5EE', color: '#173E2A', fontSize: 10, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  glassBadge: { backgroundColor: '#FFF4DC', color: '#8B5E12', fontSize: 10, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  priceText: { fontSize: 16, fontWeight: '800', color: '#173E2A' },
  ctaRow: { flexDirection: 'row', gap: 8 },
  outlineBtn: { flex: 1, borderWidth: 1, borderColor: '#173E2A', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  outlineText: { color: '#173E2A', fontWeight: '700', fontSize: 12 },
  primaryMiniBtn: { flex: 1, backgroundColor: '#173E2A', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  primaryMiniText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  compareCard: { backgroundColor: '#EEF5EE', borderRadius: 18, padding: 16, gap: 6, borderWidth: 1, borderColor: '#D6E5D4' },
  compareTitle: { fontSize: 14, fontWeight: '800', color: '#173E2A' },
  compareLine: { fontSize: 12, color: '#20352B', fontWeight: '600' },
});
