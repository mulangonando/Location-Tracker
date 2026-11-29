import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, router } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useLocationTracking, type TrackingMode } from '@/hooks/useLocationTracking';
import { MiniMap } from '@/components/MiniMap';
import { CONSENT_KEY_PREFIX, LOCATION_QUEUE_KEY, PAUSE_STATE_KEY } from '@/lib/constants';
import type { PauseState } from '@/lib/types';

// Import task definition so it registers before the app tries to use it
import '@/tasks/locationTask';

const EMPTY_PAUSE: PauseState = { is_paused: false, paused_until: null, reason: null };

export default function HomeScreen() {
  const { user, logout } = useAuth();
  const { startTracking, stopTracking, pauseTracking, resumeTracking, flushQueue } = useLocationTracking();

  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [address, setAddress] = useState<string>('');
  const [queueCount, setQueueCount] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [trackingMode, setTrackingMode] = useState<TrackingMode>('off');
  const [pauseStatus, setPauseStatus] = useState<PauseState>(EMPTY_PAUSE);

  const autoResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshStatus = useCallback(async () => {
    const raw = await AsyncStorage.getItem(LOCATION_QUEUE_KEY);
    const queue = raw ? JSON.parse(raw) : [];
    setQueueCount(queue.length);
    const ls = await AsyncStorage.getItem('salestrack_last_sync');
    setLastSync(ls ? new Date(ls).toLocaleTimeString() : null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!user) return;

      const hasConsent = await SecureStore.getItemAsync(`${CONSENT_KEY_PREFIX}${user.id}`);
      if (!hasConsent) {
        router.push('/(app)/consent');
        return;
      }

      // Check for a persisted pause state (12.6 foreground auto-resume)
      const pauseRaw = await AsyncStorage.getItem(PAUSE_STATE_KEY);
      const savedPause: PauseState = pauseRaw ? JSON.parse(pauseRaw) : EMPTY_PAUSE;

      if (savedPause.is_paused) {
        const timedAndElapsed =
          savedPause.paused_until !== null &&
          new Date(savedPause.paused_until) <= new Date();

        if (timedAndElapsed) {
          // Timed pause has expired — resume immediately
          const mode = await resumeTracking();
          if (!cancelled) { setTrackingMode(mode); setPauseStatus(EMPTY_PAUSE); }
        } else {
          // Still paused
          if (!cancelled) { setTrackingMode('paused'); setPauseStatus(savedPause); }

          // Schedule auto-resume for timed pauses that haven't elapsed yet
          if (savedPause.paused_until) {
            const msLeft = new Date(savedPause.paused_until).getTime() - Date.now();
            autoResumeTimerRef.current = setTimeout(async () => {
              const mode = await resumeTracking();
              if (!cancelled) { setTrackingMode(mode); setPauseStatus(EMPTY_PAUSE); }
            }, msLeft);
          }
        }
      } else {
        const mode = await startTracking();
        if (!cancelled) setTrackingMode(mode);
      }

      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!cancelled) {
          setCoords({ lat: loc.coords.latitude, lon: loc.coords.longitude });
          const [geo] = await Location.reverseGeocodeAsync(loc.coords);
          if (!cancelled && geo) {
            setAddress([geo.street, geo.city, geo.region].filter(Boolean).join(', '));
          }
        }
      } catch {
        // Location unavailable right now — tracking loop will still record points
      }

      await refreshStatus();
    })();

    const interval = setInterval(refreshStatus, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
      if (autoResumeTimerRef.current) clearTimeout(autoResumeTimerRef.current);
    };
  }, [user, startTracking, resumeTracking, refreshStatus]);

  async function handleSync() {
    setSyncing(true);
    try {
      await flushQueue();
      await refreshStatus();
      Alert.alert('Sync Complete', 'All pending location data has been uploaded.');
    } catch {
      Alert.alert('Sync Failed', 'Could not reach the server. Data will sync automatically when connected.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleLogout() {
    if (autoResumeTimerRef.current) clearTimeout(autoResumeTimerRef.current);
    await stopTracking();
    await logout();
  }

  function handlePausePress() {
    Alert.alert(
      'Pause Tracking',
      'How long would you like to pause location tracking?',
      [
        {
          text: '30 minutes',
          onPress: async () => {
            await pauseTracking(30);
            const paused_until = new Date(Date.now() + 30 * 60 * 1000).toISOString();
            setTrackingMode('paused');
            setPauseStatus({ is_paused: true, paused_until, reason: null });
            if (autoResumeTimerRef.current) clearTimeout(autoResumeTimerRef.current);
            autoResumeTimerRef.current = setTimeout(async () => {
              const mode = await resumeTracking();
              setTrackingMode(mode);
              setPauseStatus(EMPTY_PAUSE);
            }, 30 * 60 * 1000);
          },
        },
        {
          text: '1 hour',
          onPress: async () => {
            await pauseTracking(60);
            const paused_until = new Date(Date.now() + 60 * 60 * 1000).toISOString();
            setTrackingMode('paused');
            setPauseStatus({ is_paused: true, paused_until, reason: null });
            if (autoResumeTimerRef.current) clearTimeout(autoResumeTimerRef.current);
            autoResumeTimerRef.current = setTimeout(async () => {
              const mode = await resumeTracking();
              setTrackingMode(mode);
              setPauseStatus(EMPTY_PAUSE);
            }, 60 * 60 * 1000);
          },
        },
        {
          text: 'Until I resume',
          onPress: async () => {
            await pauseTracking(undefined);
            setTrackingMode('paused');
            setPauseStatus({ is_paused: true, paused_until: null, reason: null });
          },
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }

  async function handleResume() {
    if (autoResumeTimerRef.current) clearTimeout(autoResumeTimerRef.current);
    const mode = await resumeTracking();
    setTrackingMode(mode);
    setPauseStatus(EMPTY_PAUSE);
  }

  const dotStyle =
    trackingMode === 'paused'
      ? styles.dotOrange
      : trackingMode === 'off'
      ? styles.dotRed
      : styles.dotGreen;

  const statusLabel =
    trackingMode === 'background'
      ? 'Location tracking active'
      : trackingMode === 'foreground'
      ? 'Tracking active (only while app is open)'
      : trackingMode === 'paused'
      ? 'Tracking paused'
      : 'Tracking inactive';

  return (
    <>
      <Stack.Screen
        options={{
          title: 'SalesTrack',
          headerRight: () => (
            <TouchableOpacity onPress={handleLogout} style={{ marginRight: 4 }}>
              <Text style={styles.logoutBtn}>Logout</Text>
            </TouchableOpacity>
          ),
        }}
      />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* User Card */}
        <View style={styles.card}>
          <Text style={styles.greeting}>Hello, {user?.full_name?.split(' ')[0] ?? 'Rep'}</Text>
          <Text style={styles.email}>{user?.email}</Text>
        </View>

        {/* Tracking Status */}
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={[styles.dot, dotStyle]} />
            <Text style={styles.statusText}>{statusLabel}</Text>
          </View>

          {pauseStatus.is_paused && (
            <View style={styles.pauseBadge}>
              <Text style={styles.pauseBadgeText}>
                {pauseStatus.paused_until
                  ? `Paused — resumes at ${new Date(pauseStatus.paused_until).toLocaleTimeString()}`
                  : 'Paused — tap Resume to continue tracking'}
              </Text>
            </View>
          )}

          <View style={styles.pauseRow}>
            {pauseStatus.is_paused ? (
              <TouchableOpacity style={styles.resumeBtn} onPress={handleResume}>
                <Text style={styles.resumeBtnText}>Resume Tracking</Text>
              </TouchableOpacity>
            ) : (
              trackingMode !== 'off' && (
                <TouchableOpacity style={styles.pauseBtn} onPress={handlePausePress}>
                  <Text style={styles.pauseBtnText}>Pause Tracking</Text>
                </TouchableOpacity>
              )
            )}
          </View>
        </View>

        {/* Current Location */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Current Location</Text>
          {coords ? (
            <>
              <Text style={styles.coords}>
                {coords.lat.toFixed(6)}, {coords.lon.toFixed(6)}
              </Text>
              {address ? <Text style={styles.address}>{address}</Text> : null}
              <View style={styles.mapWrap}>
                <MiniMap latitude={coords.lat} longitude={coords.lon} />
              </View>
            </>
          ) : (
            <ActivityIndicator color="#1A56DB" style={{ marginTop: 8 }} />
          )}
        </View>

        {/* Sync Status */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sync Status</Text>
          <Text style={styles.syncInfo}>
            Pending points: <Text style={styles.bold}>{queueCount}</Text>
          </Text>
          {lastSync ? (
            <Text style={styles.syncInfo}>Last sync: <Text style={styles.bold}>{lastSync}</Text></Text>
          ) : (
            <Text style={styles.syncInfo}>Not yet synced this session</Text>
          )}

          <TouchableOpacity
            style={[styles.syncBtn, syncing && styles.syncBtnDisabled]}
            onPress={handleSync}
            disabled={syncing}
          >
            {syncing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.syncBtnText}>Sync Now</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  content: { padding: 16, paddingBottom: 32 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  greeting: { fontSize: 22, fontWeight: '800', color: '#111827' },
  email: { fontSize: 13, color: '#6B7280', marginTop: 2 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#6B7280', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  dotGreen: { backgroundColor: '#10B981' },
  dotRed: { backgroundColor: '#EF4444' },
  dotOrange: { backgroundColor: '#F59E0B' },
  statusText: { fontSize: 15, fontWeight: '600', color: '#374151' },
  pauseBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pauseBadgeText: { fontSize: 13, color: '#92400E', fontWeight: '600' },
  pauseRow: { marginTop: 12 },
  pauseBtn: {
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  pauseBtnText: { color: '#B45309', fontSize: 14, fontWeight: '700' },
  resumeBtn: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  resumeBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  coords: { fontSize: 16, fontWeight: '600', color: '#1A56DB', fontVariant: ['tabular-nums'] },
  address: { fontSize: 13, color: '#6B7280', marginTop: 4 },
  mapWrap: { marginTop: 12 },
  syncInfo: { fontSize: 14, color: '#374151', marginBottom: 4 },
  bold: { fontWeight: '700' },
  syncBtn: {
    backgroundColor: '#1A56DB',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  syncBtnDisabled: { backgroundColor: '#93AAED' },
  syncBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  logoutBtn: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
