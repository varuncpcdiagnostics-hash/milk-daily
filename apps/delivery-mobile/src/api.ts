import * as SecureStore from 'expo-secure-store';
import { MilkApiClient } from '@milk/api-client';

const ACCESS_KEY = 'nila_rider_access_token';
const REFRESH_KEY = 'nila_rider_refresh_token';

export async function saveRiderTokens(accessToken: string, refreshToken: string) {
  await SecureStore.setItemAsync(ACCESS_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_KEY, refreshToken);
}

export async function getRiderAccessToken() {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function clearRiderTokens() {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://milk-daily.vercel.app/api/v1';

export const riderApi = new MilkApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken: getRiderAccessToken,
  credentials: 'omit',
});
