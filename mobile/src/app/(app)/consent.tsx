import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Linking,
  ActivityIndicator,
} from 'react-native';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import api from '@/lib/api';
import { CONSENT_KEY_PREFIX, LOCATION_CONFIG_KEY } from '@/lib/constants';

export default function ConsentScreen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);

  async function handleAccept() {
    setLoading(true);
    try {
      // Step 1: foreground permission (required)
      const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
      if (fgStatus !== 'granted') {
        showDeniedAlert();
        return;
      }

      // Step 2: background permission (best-effort).
      // Not available in Expo Go — the call can throw or return non-granted there.
      // We don't block on it: foreground tracking still works, and a dev build
      // will grant true background. Never let this crash the flow.
      try {
        await Location.requestBackgroundPermissionsAsync();
      } catch {
        // Background not supported in this runtime (e.g. Expo Go) — continue.
      }

      // Store consent per user so they're never asked again
      if (user) {
        await SecureStore.setItemAsync(`${CONSENT_KEY_PREFIX}${user.id}`, 'true');
      }

      // Fetch the server-driven tracking config and cache it for the tracking
      // hook to use. Non-fatal: if it fails, sensible defaults are used.
      try {
        const { data } = await api.get('/location/config');
        await AsyncStorage.setItem(LOCATION_CONFIG_KEY, JSON.stringify(data));
      } catch {
        // Offline or server unreachable — defaults apply until next fetch.
      }

      router.replace('/(app)');
    } catch (err: any) {
      Alert.alert('Something went wrong', err?.message ?? 'Could not complete consent. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function showDeniedAlert() {
    Alert.alert(
      'Location Permission Required',
      'SalesTrack cannot function without location access. Please grant permission to continue.',
      [
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Location Consent</Text>
        <Text style={styles.subtitle}>Please read and accept before continuing</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Why we need your location</Text>
          <Text style={styles.body}>
            SalesTrack records your GPS coordinates while you are logged in to verify field visit
            coverage, support route optimisation, and provide accurate sales activity records tied to
            physical locations.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>What we collect</Text>
          <Text style={styles.body}>
            • GPS latitude &amp; longitude{'\n'}
            • Accuracy radius{'\n'}
            • Timestamp of each reading{'\n'}
            {'\n'}
            We do <Text style={styles.bold}>not</Text> collect location when you are logged out.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>How it is used</Text>
          <Text style={styles.body}>
            Location data is stored securely on company servers and accessible only to authorised
            managers. It is used solely for business operations — visit verification, route planning,
            and compliance reporting.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your rights</Text>
          <Text style={styles.body}>
            You may withdraw consent at any time by logging out or revoking location permission in
            your device settings. Contact your manager for data access or deletion requests.
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Permission required</Text>
          <Text style={styles.body}>
            You will be asked to grant <Text style={styles.bold}>Always Allow</Text> location access.
            This enables background tracking while the app is not in the foreground. This is mandatory
            for the app to function correctly.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleAccept}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>I Understand &amp; Accept</Text>
          )}
        </TouchableOpacity>
        <Text style={styles.footerNote}>
          By tapping Accept you confirm you have read the above and consent to location tracking
          while logged in.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0F4FF' },
  header: {
    backgroundColor: '#1A56DB',
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 24,
  },
  title: { fontSize: 26, fontWeight: '800', color: '#fff' },
  subtitle: { fontSize: 13, color: '#BFDBFE', marginTop: 4 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 8 },
  section: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#1A56DB', marginBottom: 8 },
  body: { fontSize: 14, color: '#374151', lineHeight: 21 },
  bold: { fontWeight: '700' },
  footer: { padding: 20, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  button: {
    backgroundColor: '#1A56DB',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  buttonDisabled: { backgroundColor: '#93AAED' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  footerNote: { fontSize: 11, color: '#9CA3AF', textAlign: 'center', marginTop: 10, lineHeight: 16 },
});
