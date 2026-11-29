import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import Constants from 'expo-constants';

// expo-maps ships a native module that is NOT present in Expo Go. Requiring it
// there would crash the Home screen, so we only load it in a real build and
// show a friendly placeholder inside Expo Go.
const isExpoGo = Constants.executionEnvironment === 'storeClient';

let AppleMaps: any = null;
let GoogleMaps: any = null;
if (!isExpoGo) {
  const maps = require('expo-maps');
  AppleMaps = maps.AppleMaps;
  GoogleMaps = maps.GoogleMaps;
}

export function MiniMap({ latitude, longitude }: { latitude: number; longitude: number }) {
  const position = { coordinates: { latitude, longitude }, zoom: 15 };

  if (isExpoGo) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderTitle}>Map preview</Text>
        <Text style={styles.placeholderText}>
          The live map appears here in the installed app. Maps can't run inside Expo Go.
        </Text>
      </View>
    );
  }

  if (Platform.OS === 'ios') {
    return (
      <AppleMaps.View
        style={styles.map}
        cameraPosition={position}
        annotations={[{ coordinates: position.coordinates, title: 'You are here' }]}
      />
    );
  }

  return (
    <GoogleMaps.View
      style={styles.map}
      cameraPosition={position}
      markers={[{ coordinates: position.coordinates, title: 'You are here' }]}
    />
  );
}

const styles = StyleSheet.create({
  map: { height: 180, borderRadius: 12, overflow: 'hidden' },
  placeholder: {
    height: 120,
    borderRadius: 12,
    backgroundColor: '#E5ECFB',
    borderWidth: 1,
    borderColor: '#C7D7F5',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  placeholderTitle: { fontSize: 14, fontWeight: '700', color: '#1A56DB', marginBottom: 4 },
  placeholderText: { fontSize: 12, color: '#6B7280', textAlign: 'center', lineHeight: 17 },
});
