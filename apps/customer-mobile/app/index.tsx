import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Locale, ProductDto, ServiceabilityResponse } from '@milk/contracts';
import { formatInrPaise, t } from '@milk/i18n';
import { customerApi, getAccessToken } from '../src/api';

export default function CustomerHomeScreen() {
  const [locale, setLocale] = useState<Locale>('en');
  const [pin, setPin] = useState('600024');
  const [result, setResult] = useState<ServiceabilityResponse | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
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
        frequency: 'DAILY',
        quantity: 1,
        pin,
      });
      setActionNotice(`Subscription active starting ${res.data.startDate}`);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : t(locale, 'error.validation'));
    }
  }

  async function handleQuickBuyOnce(variantId: string) {
    setActionNotice(null);
    const token = await getAccessToken();
    if (!token) {
      setActionNotice('Please sign in on the Profile tab first.');
      return;
    }
    try {
      await customerApi.upsertCartItem({ variantId, qty: 1, intent: 'ONE_TIME' });
      const quote = await customerApi.createCheckoutQuote({});
      const confirmed = await customerApi.confirmCheckout(
        { quoteId: quote.data.quoteId, paymentMode: 'PREPAID' },
        `mobile-${quote.data.quoteId}`
      );
      setActionNotice(`Order ${confirmed.data.orderNo} scheduled for ${confirmed.data.serviceDate}.`);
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
        <Text style={styles.heroBadge}>CHENNAI PILOT · 4°C COLD CHAIN</Text>
        <Text style={styles.heroTitle}>{t(locale, 'brand.name')}</Text>
        <Text style={styles.heroSubtitle}>{t(locale, 'storefront.heroTitle')}</Text>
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
            {v?.pricePaise && (
              <Text style={styles.priceText}>{formatInrPaise(v.pricePaise, locale)}</Text>
            )}
            {v && (
              <View style={styles.ctaRow}>
                <Pressable onPress={() => handleQuickBuyOnce(v.id)} style={styles.outlineBtn}>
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 14 },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#286344',
    backgroundColor: '#FFFFFF',
  },
  langPillActive: { backgroundColor: '#286344' },
  langText: { color: '#20352B', fontWeight: '600', fontSize: 13 },
  langTextActive: { color: '#FFFFFF' },
  heroCard: {
    backgroundColor: '#286344',
    borderRadius: 22,
    padding: 20,
    gap: 8,
    borderWidth: 1,
    borderColor: '#8DBF67',
  },
  heroBadge: { color: '#F5C66B', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroSubtitle: { fontSize: 14, color: '#EEF5EE', lineHeight: 20 },
  noticeCard: { backgroundColor: '#EEF5EE', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#286344' },
  noticeText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#20352B' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#8DBF67',
    borderRadius: 12,
    paddingHorizontal: 12,
    color: '#20352B',
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#286344',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  resultText: { fontSize: 13, color: '#20352B', lineHeight: 19 },
  errorText: { fontSize: 13, color: '#B91C1C' },
  productCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2ECE2',
  },
  productRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  productTitle: { fontSize: 15, fontWeight: '700', color: '#20352B', flex: 1 },
  packBadge: {
    backgroundColor: '#EEF5EE',
    color: '#286344',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  priceText: { fontSize: 16, fontWeight: '800', color: '#286344' },
  ctaRow: { flexDirection: 'row', gap: 8 },
  outlineBtn: { flex: 1, borderWidth: 1, borderColor: '#286344', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  outlineText: { color: '#286344', fontWeight: '700', fontSize: 12 },
  primaryMiniBtn: { flex: 1, backgroundColor: '#286344', borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
  primaryMiniText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
