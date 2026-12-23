import { Tabs } from 'expo-router';
import { t } from '@milk/i18n';

export default function CustomerTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#286344',
        tabBarInactiveTintColor: '#20352B',
        headerStyle: { backgroundColor: '#F7FAF4' },
        headerTintColor: '#286344',
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('en', 'nav.home') }} />
      <Tabs.Screen name="subscriptions" options={{ title: t('en', 'nav.subscriptions') }} />
      <Tabs.Screen name="orders" options={{ title: t('en', 'nav.orders') }} />
      <Tabs.Screen name="wallet" options={{ title: t('en', 'nav.wallet') }} />
      <Tabs.Screen name="profile" options={{ title: t('en', 'nav.profile') }} />
    </Tabs>
  );
}
