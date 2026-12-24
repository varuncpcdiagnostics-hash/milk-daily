import { Tabs } from 'expo-router';
import { t } from '@milk/i18n';

export default function DeliveryLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#286344',
        tabBarInactiveTintColor: '#20352B',
        headerStyle: { backgroundColor: '#286344' },
        headerTintColor: '#FFFFFF',
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('en', 'rider.todaysRoute') }} />
      <Tabs.Screen name="sync" options={{ title: 'Offline Sync' }} />
      <Tabs.Screen name="closure" options={{ title: t('en', 'rider.closure') }} />
    </Tabs>
  );
}
