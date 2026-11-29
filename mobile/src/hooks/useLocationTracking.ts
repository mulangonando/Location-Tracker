import { useEffect, useRef, useCallback } from 'react';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '@/lib/api';
import { LOCATION_TASK_NAME, LOCATION_QUEUE_KEY, LOCATION_CONFIG_KEY, PAUSE_STATE_KEY } from '@/lib/constants';
import type { LocationConfig, LocationPoint } from '@/lib/types';

const DEFAULT_CONFIG: LocationConfig = {
  location_interval_minutes: 5,
  sync_interval_minutes: 10,
};

export type TrackingMode = 'background' | 'foreground' | 'off' | 'paused';

function makeUuid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function enqueuePoint(loc: Location.LocationObject) {
  const point: LocationPoint = {
    client_uuid: makeUuid(),
    latitude: loc.coords.latitude,
    longitude: loc.coords.longitude,
    accuracy: loc.coords.accuracy,
    speed: loc.coords.speed,
    captured_at: new Date(loc.timestamp).toISOString(),
  };
  const existing = await AsyncStorage.getItem(LOCATION_QUEUE_KEY);
  const queue: LocationPoint[] = existing ? JSON.parse(existing) : [];
  await AsyncStorage.setItem(LOCATION_QUEUE_KEY, JSON.stringify([...queue, point]));
}

export function useLocationTracking() {
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fgWatchRef = useRef<Location.LocationSubscription | null>(null);
  const modeRef = useRef<TrackingMode>('off');

  const flushQueue = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(LOCATION_QUEUE_KEY);
      if (!raw) return;
      const queue: LocationPoint[] = JSON.parse(raw);
      if (!queue.length) return;

      await api.post('/location/batch', { points: queue });

      // Remove all sent items (saved OR skipped-as-duplicate).
      // Re-read after the POST so any points recorded mid-flight are preserved.
      const sentSet = new Set(queue.map((p) => p.client_uuid));
      const latestRaw = await AsyncStorage.getItem(LOCATION_QUEUE_KEY);
      const latestQueue: LocationPoint[] = latestRaw ? JSON.parse(latestRaw) : [];
      await AsyncStorage.setItem(
        LOCATION_QUEUE_KEY,
        JSON.stringify(latestQueue.filter((p) => !sentSet.has(p.client_uuid)))
      );
      await AsyncStorage.setItem('salestrack_last_sync', new Date().toISOString());
    } catch {
      // Silently retry next cycle — offline is expected
    }
  }, []);

  // Returns 'background' in a dev build, 'foreground' in Expo Go
  const startTracking = useCallback(async (): Promise<TrackingMode> => {
    const configRaw = await AsyncStorage.getItem(LOCATION_CONFIG_KEY);
    const config: LocationConfig = configRaw ? JSON.parse(configRaw) : DEFAULT_CONFIG;
    const intervalMs = config.location_interval_minutes * 60 * 1000;

    try {
      const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
      if (!alreadyRunning) {
        await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: intervalMs,
          distanceInterval: 0,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'SalesTrack',
            notificationBody: 'Location tracking is active',
            notificationColor: '#1A56DB',
          },
        });
      }
      modeRef.current = 'background';
    } catch {
      if (!fgWatchRef.current) {
        fgWatchRef.current = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, timeInterval: intervalMs, distanceInterval: 0 },
          (loc) => { enqueuePoint(loc); }
        );
      }
      modeRef.current = 'foreground';
    }

    if (syncTimerRef.current) clearInterval(syncTimerRef.current);
    syncTimerRef.current = setInterval(flushQueue, config.sync_interval_minutes * 60 * 1000);
    flushQueue();

    return modeRef.current;
  }, [flushQueue]);

  // Stops GPS only; sync timer keeps running so queued points can still upload
  const pauseTracking = useCallback(async (durationMinutes?: number, reason?: string): Promise<void> => {
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
    if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (fgWatchRef.current) {
      fgWatchRef.current.remove();
      fgWatchRef.current = null;
    }
    modeRef.current = 'paused';

    const paused_until = durationMinutes
      ? new Date(Date.now() + durationMinutes * 60 * 1000).toISOString()
      : null;
    await AsyncStorage.setItem(
      PAUSE_STATE_KEY,
      JSON.stringify({ is_paused: true, paused_until, reason: reason ?? null })
    );

    const body: Record<string, unknown> = {};
    if (durationMinutes) body.duration_minutes = durationMinutes;
    if (reason) body.reason = reason;
    api.post('/location/pause', body).catch(() => {});
  }, []);

  const resumeTracking = useCallback(async (): Promise<TrackingMode> => {
    await AsyncStorage.removeItem(PAUSE_STATE_KEY);
    api.post('/location/resume', {}).catch(() => {});
    return startTracking();
  }, [startTracking]);

  const stopTracking = useCallback(async () => {
    const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME).catch(() => false);
    if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    if (fgWatchRef.current) {
      fgWatchRef.current.remove();
      fgWatchRef.current = null;
    }
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    modeRef.current = 'off';
    await AsyncStorage.removeItem(PAUSE_STATE_KEY);
    await flushQueue();
  }, [flushQueue]);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current) clearInterval(syncTimerRef.current);
      if (fgWatchRef.current) fgWatchRef.current.remove();
    };
  }, []);

  return { startTracking, stopTracking, pauseTracking, resumeTracking, flushQueue };
}
