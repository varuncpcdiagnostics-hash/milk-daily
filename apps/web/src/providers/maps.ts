import { getServerEnv } from '@/env';

export async function resolveGeocodeFallback(pin: string): Promise<{
  provider: 'mock' | 'google_maps';
  lat: number | null;
  lng: number | null;
}> {
  const env = getServerEnv();
  if (env.MAPS_PROVIDER === 'mock') {
    const illustrativeCoords: Record<string, { lat: number; lng: number }> = {
      '600024': { lat: 13.0521, lng: 80.2255 },
      '600017': { lat: 13.0418, lng: 80.2341 },
      '600042': { lat: 12.9815, lng: 80.218 },
    };
    const match = illustrativeCoords[pin];
    return { provider: 'mock', lat: match?.lat ?? null, lng: match?.lng ?? null };
  }
  return { provider: 'google_maps', lat: null, lng: null };
}
