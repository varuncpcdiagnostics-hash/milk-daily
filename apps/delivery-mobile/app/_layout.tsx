import { Tabs } from 'expo-router';
import { t } from '@milk/i18n';

export default function DeliveryLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#173E2A',
        tabBarInactiveTintColor: '#64748B',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2ECE2',
          height: 62,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
        headerStyle: { backgroundColor: '#173E2A' },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '800', fontSize: 17 },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('en', 'rider.todaysRoute'), tabBarLabel: 'Route' }} />
      <Tabs.Screen name="sync" options={{ title: 'Offline Sync Engine', tabBarLabel: 'Sync' }} />
      <Tabs.Screen name="closure" options={{ title: t('en', 'rider.closure'), tabBarLabel: 'Settlement' }} />
    </Tabs>
  );
}
