import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Locale, ServiceabilityResponse } from '@milk/contracts';
import { t } from '@milk/i18n';
import { customerApi } from '../src/api';

export default function CustomerHomeScreen() {
  const [locale, setLocale] = useState<Locale>('en');
  const [pin, setPin] = useState('600024');
  const [result, setResult] = useState<ServiceabilityResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function checkPin() {
    setError(null);
    try {
      const res = await customerApi.checkServiceability({ pin });
      setResult(res.data);
    } catch {
      setError(t(locale, 'error.generic'));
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

      <View style={styles.card}>
        <Text style={styles.title}>{t(locale, 'brand.name')}</Text>
        <Text style={styles.subtitle}>{t(locale, 'storefront.heroTitle')}</Text>
      </View>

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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#F7FAF4', flexGrow: 1, gap: 16 },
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
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10 },
  title: { fontSize: 20, fontWeight: '700', color: '#286344' },
  subtitle: { fontSize: 15, color: '#20352B' },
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
});
