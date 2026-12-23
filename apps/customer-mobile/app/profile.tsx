import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { t } from '@milk/i18n';
import { clearTokens, customerApi, saveTokens } from '../src/api';

export default function ProfileTab() {
  const [phone, setPhone] = useState('+919000000101');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('123456');
  const [status, setStatus] = useState<string>('Signed out');

  async function sendOtp() {
    const res = await customerApi.requestOtp({ phone, purpose: 'CUSTOMER_LOGIN', locale: 'en' });
    setChallengeId(res.data.challengeId);
    setStatus(`OTP requested (mock: ${res.data.mockHint ?? 'sent'})`);
  }

  async function verify() {
    if (!challengeId) return;
    const res = await customerApi.verifyOtp({ challengeId, code });
    await saveTokens(res.data.accessToken, res.data.refreshToken);
    setStatus(`Signed in as ${res.data.user.phoneE164}`);
  }

  async function logout() {
    await clearTokens();
    setChallengeId(null);
    setStatus('Signed out');
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{t('en', 'auth.customerTitle')}</Text>
      <Text style={styles.status}>{status}</Text>
      <TextInput value={phone} onChangeText={setPhone} style={styles.input} />
      {!challengeId ? (
        <Pressable onPress={sendOtp} style={styles.button}>
          <Text style={styles.buttonText}>{t('en', 'auth.otpSend')}</Text>
        </Pressable>
      ) : (
        <>
          <TextInput value={code} onChangeText={setCode} style={styles.input} maxLength={6} />
          <Pressable onPress={verify} style={styles.button}>
            <Text style={styles.buttonText}>{t('en', 'auth.otpVerify')}</Text>
          </Pressable>
        </>
      )}
      <Pressable onPress={logout} style={styles.outlineButton}>
        <Text style={styles.outlineText}>{t('en', 'action.logout')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#F7FAF4', gap: 12 },
  heading: { fontSize: 18, fontWeight: '700', color: '#286344' },
  status: { fontSize: 13, color: '#20352B' },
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
});
