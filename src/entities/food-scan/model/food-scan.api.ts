import { Platform } from 'react-native';

import { api } from '@shared/api';
import { bytesToDataUri } from '@shared/lib';

import type { FoodScanKind, FoodScanView } from './food-scan.types';

export interface ScanPhoto {
  uri: string;
  name: string;
  type: string;
}

// Sends the photo to be scanned. Answers with the job to follow (the scan takes longer than two seconds). The server never stores the photo.
export async function startFoodScan(kind: FoodScanKind, photo: ScanPhoto): Promise<{ job_id: string }> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    // Browsers need a real Blob in FormData; the native { uri, name, type } object is ignored.
    form.append('photo', await (await fetch(photo.uri)).blob(), photo.name);
  } else {
    form.append('photo', { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
  }
  const { data } = await api.post<{ job_id: string }>(`/v1/food-scans/${kind}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return data;
}

// One page of scans, newest first. before (a time) reads the page of scans older than it.
export async function fetchFoodScans(kind: FoodScanKind, limit = 20, before?: string): Promise<FoodScanView[]> {
  const { data } = await api.get<FoodScanView[]>('/v1/food-scans', { params: { kind, limit, ...(before ? { before } : {}) } });
  return data;
}

export async function fetchFoodScan(id: string): Promise<FoodScanView> {
  const { data } = await api.get<FoodScanView>(`/v1/food-scans/${id}`);
  return data;
}

// The photo that was scanned, as an address the Image component can show. It is fetched with the person's sign-in.
export async function fetchFoodScanPhoto(id: string): Promise<string> {
  const response = await api.get<ArrayBuffer>(`/v1/food-scans/${id}/photo`, { responseType: 'arraybuffer' });
  const mime = String(response.headers['content-type'] ?? 'image/jpeg').split(';')[0];
  return bytesToDataUri(new Uint8Array(response.data), mime);
}

// Fix Results: the person's correction, in a few words. Answers with the job to follow, as a scan does; the same scan then holds the new estimate.
export async function fixFoodScan(id: string, correction: string): Promise<{ job_id: string }> {
  const { data } = await api.post<{ job_id: string }>(`/v1/food-scans/${id}/fix`, { correction });
  return data;
}

export async function requestMoreFridgeIdeas(id: string): Promise<{ job_id: string }> {
  const { data } = await api.post<{ job_id: string }>(`/v1/food-scans/${id}/more-ideas`);
  return data;
}

export async function deleteFoodScan(id: string): Promise<void> {
  await api.delete(`/v1/food-scans/${id}`);
}

// Saves how many servings of a meal the person is eating, with the scan on the server.
export async function saveFoodScanServings(id: string, servings: number): Promise<FoodScanView> {
  const { data } = await api.patch<FoodScanView>(`/v1/food-scans/${id}/servings`, { servings });
  return data;
}
