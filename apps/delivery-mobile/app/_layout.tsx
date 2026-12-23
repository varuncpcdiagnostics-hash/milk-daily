import { Stack } from 'expo-router';
import { t } from '@milk/i18n';

export default function DeliveryLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#286344' },
        headerTintColor: '#FFFFFF',
      }}
    >
      <Stack.Screen name="index" options={{ title: t('en', 'rider.title') }} />
    </Stack>
  );
}
