import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Locale } from '@milk/contracts';
import { t } from '@milk/i18n';
import { API_BASE_URL, clearTokens, customerApi, getAccessToken, saveTokens } from '../src/api';

export default function ProfileTab() {
  const [locale, setLocale] = useState<Locale>('en');
  const [phone, setPhone] = useState('+919000000101');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('123456');
  const [status, setStatus] = useState<string>('Signed out');
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [applyCode, setApplyCode] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [addresses, setAddresses] = useState<Array<{ id: string; line1: string; pin: string }>>([]);

  const loadAccountExtras = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) return;
    const [me, refs, addrs] = await Promise.all([
      customerApi.getMe().catch(() => null),
      customerApi.getReferrals().catch(() => null),
      customerApi.getAddresses().catch(() => null),
    ]);
    if (me?.data) setStatus(`Signed in as ${me.data.name ?? me.data.phoneE164}`);
    if (refs?.data?.referralCode) setReferralCode(refs.data.referralCode);
    if (addrs?.data) setAddresses(addrs.data);
  }, []);

  useEffect(() => {
    loadAccountExtras().catch(() => null);
  }, [loadAccountExtras]);

  async function sendOtp() {
    const res = await customerApi.requestOtp({ phone, purpose: 'CUSTOMER_LOGIN', locale });
    setChallengeId(res.data.challengeId);
    setStatus(`OTP requested (mock: ${res.data.mockHint ?? 'sent'})`);
  }

  async function verify() {
    if (!challengeId) return;
    const res = await customerApi.verifyOtp({ challengeId, code });
    await saveTokens(res.data.accessToken, res.data.refreshToken);
    setStatus(`Signed in as ${res.data.user.phoneE164}`);
    await loadAccountExtras();
  }

  async function handleApplyReferral() {
    if (!applyCode.trim()) return;
    try {
      await customerApi.applyReferral(applyCode.trim());
      setStatus(`Referral ${applyCode.trim().toUpperCase()} applied.`);
      setApplyCode('');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Invalid or blocked referral');
    }
  }

  async function handleCreateTicket() {
    if (!ticketSubject.trim() || !ticketBody.trim()) return;
    try {
      await customerApi.createTicket({
        subject: ticketSubject.trim(),
        category: 'OTHER',
        body: ticketBody.trim(),
      });
      setTicketSubject('');
      setTicketBody('');
      setStatus('Support ticket submitted.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Sign in required for tickets');
    }
  }

  async function logout() {
    await clearTokens();
    setChallengeId(null);
    setReferralCode(null);
    setAddresses([]);
    setStatus('Signed out');
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>{t(locale, 'auth.customerTitle')}</Text>
      <Text style={styles.status}>{status}</Text>
      <Text style={styles.meta}>API Endpoint: {API_BASE_URL}</Text>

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

      <TextInput value={phone} onChangeText={setPhone} style={styles.input} />
      {!challengeId ? (
        <Pressable onPress={sendOtp} style={styles.button}>
          <Text style={styles.buttonText}>{t(locale, 'auth.otpSend')}</Text>
        </Pressable>
      ) : (
        <>
          <TextInput value={code} onChangeText={setCode} style={styles.input} maxLength={6} />
          <Pressable onPress={verify} style={styles.button}>
            <Text style={styles.buttonText}>{t(locale, 'auth.otpVerify')}</Text>
          </Pressable>
        </>
      )}

      {addresses.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.subHeading}>Saved Delivery Addresses</Text>
          {addresses.map((a) => (
            <Text key={a.id} style={styles.meta}>
              • {a.line1} ({a.pin})
            </Text>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.subHeading}>
          Referrals {referralCode ? `· Code: ${referralCode}` : ''}
        </Text>
        <TextInput
          value={applyCode}
          onChangeText={setApplyCode}
          placeholder="Enter friend referral code"
          style={styles.input}
        />
        <Pressable onPress={handleApplyReferral} style={styles.outlineButton}>
          <Text style={styles.outlineText}>Apply Referral Code</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.subHeading}>Support Ticket</Text>
        <TextInput
          value={ticketSubject}
          onChangeText={setTicketSubject}
          placeholder="Subject"
          style={styles.input}
        />
        <TextInput
          value={ticketBody}
          onChangeText={setTicketBody}
          placeholder="Describe your question or issue"
          style={styles.input}
        />
        <Pressable onPress={handleCreateTicket} style={styles.outlineButton}>
          <Text style={styles.outlineText}>Submit Support Ticket</Text>
        </Pressable>
      </View>

      <Pressable onPress={logout} style={styles.outlineButton}>
        <Text style={styles.outlineText}>{t(locale, 'action.logout')}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, backgroundColor: '#F7FAF4', gap: 12 },
  heading: { fontSize: 18, fontWeight: '700', color: '#286344' },
  subHeading: { fontSize: 14, fontWeight: '700', color: '#286344' },
  status: { fontSize: 13, color: '#20352B', fontWeight: '600' },
  meta: { fontSize: 12, color: '#20352B' },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: { minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: '#286344', backgroundColor: '#FFFFFF' },
  langPillActive: { backgroundColor: '#286344' },
  langText: { color: '#20352B', fontWeight: '600', fontSize: 12 },
  langTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, gap: 10 },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#8DBF67',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  button: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#286344',
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700' },
  outlineButton: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#286344',
    justifyContent: 'center',
    alignItems: 'center',
  },
  outlineText: { color: '#286344', fontWeight: '600' },
});
