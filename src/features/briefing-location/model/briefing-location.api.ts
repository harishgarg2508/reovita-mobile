import { api } from '@shared/api';

// PUT /v1/briefing/location. The server rounds the coordinates to 2 decimals before saving.
// Coordinates are never logged on the client.
export async function saveBriefingLocation(lat: number, lng: number, tz: string): Promise<void> {
  await api.put('/v1/briefing/location', { lat, lng, tz });
}
