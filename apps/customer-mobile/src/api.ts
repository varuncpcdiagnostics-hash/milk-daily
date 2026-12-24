import * as SecureStore from 'expo-secure-store';
import { MilkApiClient } from '@milk/api-client';

const ACCESS_KEY = 'nila_customer_access_token';
const REFRESH_KEY = 'nila_customer_refresh_token';

export async function saveTokens(accessToken: string, refreshToken: string) {
  await SecureStore.setItemAsync(ACCESS_KEY, accessToken);
  await SecureStore.setItemAsync(REFRESH_KEY, refreshToken);
}

export async function getAccessToken() {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://milk-daily.vercel.app/api/v1';

export const customerApi = new MilkApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken,
  credentials: 'omit',
});
