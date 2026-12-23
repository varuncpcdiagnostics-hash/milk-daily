import { StyleSheet, Text, View } from 'react-native';
import { t } from '@milk/i18n';

export default function WalletTab() {
  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{t('en', 'nav.wallet')}</Text>
      <Text style={styles.body}>Phase 6 enables prepaid store credit ledger and gateway recharge.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: '#F7FAF4', gap: 8 },
  heading: { fontSize: 18, fontWeight: '700', color: '#286344' },
  body: { fontSize: 14, color: '#20352B' },
});
