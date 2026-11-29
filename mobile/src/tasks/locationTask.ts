import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LOCATION_TASK_NAME, LOCATION_QUEUE_KEY } from '@/lib/constants';
import type { LocationPoint } from '@/lib/types';

// Must be defined at top level (outside components) for background execution
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: any) => {
  if (error) {
    console.error('[LocationTask] Error:', error.message);
    return;
  }

  const locations: Location.LocationObject[] = data?.locations ?? [];
  if (!locations.length) return;

  const points: LocationPoint[] = locations.map((loc) => ({
    client_uuid: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    accuracy: loc.coords.accuracy,
    speed: loc.coords.speed,
    captured_at: new Date(loc.timestamp).toISOString(),
  }));

  try {
    const existing = await AsyncStorage.getItem(LOCATION_QUEUE_KEY);
    const queue: LocationPoint[] = existing ? JSON.parse(existing) : [];
    await AsyncStorage.setItem(LOCATION_QUEUE_KEY, JSON.stringify([...queue, ...points]));
  } catch (e) {
    console.error('[LocationTask] Failed to enqueue:', e);
  }
});
