import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Locale } from '@milk/contracts';
import { t } from '@milk/i18n';
import { clearRiderTokens, riderApi, saveRiderTokens } from '../src/api';
import { countPendingOfflineOps } from '../src/storage/offlineQueue';

export default function RiderHomeScreen() {
  const [locale, setLocale] = useState<Locale>('en');
  const [identifier, setIdentifier] = useState('rider1@pilot.example');
  const [password, setPassword] = useState('PilotDev!2026');
  const [riderName, setRiderName] = useState<string | null>(null);
  const [pendingOps, setPendingOps] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    countPendingOfflineOps().then(setPendingOps).catch(() => setPendingOps(0));
  }, []);

  async function handleLogin() {
    setError(null);
    try {
      const res = await riderApi.staffLogin({ identifier, password });
      await saveRiderTokens(res.data.accessToken, res.data.refreshToken);
      setRiderName(res.data.user.name ?? res.data.user.phoneE164);
    } catch {
      setError(t(locale, 'error.unauthorized'));
    }
  }

  async function handleLogout() {
    await clearRiderTokens();
    setRiderName(null);
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.heroHeader}>
        <Text style={styles.heroEyebrow}>RIDER DISPATCH · CHENNAI HUB</Text>
        <Text style={styles.heroTitle}>{t(locale, 'rider.title')}</Text>
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineText}>
            {t(locale, 'rider.offlineReady', { count: pendingOps })}
          </Text>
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

      {!riderName ? (
        <View style={styles.card}>
          <Text style={styles.heading}>{t(locale, 'auth.staffTitle')}</Text>
          <TextInput value={identifier} onChangeText={setIdentifier} style={styles.input} />
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            style={styles.input}
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <Pressable onPress={handleLogin} style={styles.button}>
            <Text style={styles.buttonText}>{t(locale, 'action.login')}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.heading}>{t(locale, 'rider.todaysRoute')}</Text>
          <Text style={styles.body}>Rider: {riderName}</Text>
          <Text style={styles.body}>
            Assigned to Kodambakkam Cold Hub · Offline SQLite queue active for stop confirmations, bottle returns, and cash reconciliation.
          </Text>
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
  heroHeader: {
    backgroundColor: '#286344',
    borderRadius: 20,
    padding: 18,
    gap: 8,
  },
  heroEyebrow: { color: '#F5C66B', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  heroTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  offlineBanner: {
    borderRadius: 12,
    backgroundColor: '#F5C66B',
    padding: 10,
  },
  offlineText: { fontSize: 12, fontWeight: '700', color: '#20352B' },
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
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, gap: 12 },
  heading: { fontSize: 18, fontWeight: '700', color: '#286344' },
  body: { fontSize: 14, color: '#20352B', lineHeight: 20 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#8DBF67',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#286344',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700' },
  outlineButton: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#286344',
    justifyContent: 'center',
    alignItems: 'center',
  },
  outlineText: { color: '#286344', fontWeight: '600' },
  errorText: { fontSize: 13, color: '#B91C1C' },
});
