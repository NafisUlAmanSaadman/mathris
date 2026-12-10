import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { db } from '../data/sqliteRepository';
import { useProgressStore } from '../store/progressStore';
import { loadSounds } from '../engine/audio';
import { Colors } from '../constants/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

let bootPromise: Promise<void> | null = null;

function bootApp(): Promise<void> {
  if (!bootPromise) {
    bootPromise = (async () => {
      try {
        await db.initialize();
        await useProgressStore.getState().load();
        await loadSounds();
      } catch (err) {
        console.error('[Mathris] Boot error:', err);
      }
    })();
  }
  return bootPromise;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    'Outfit-Regular': require('../assets/fonts/Outfit-Regular.ttf'),
    'Outfit-Medium': require('../assets/fonts/Outfit-Medium.ttf'),
    'Outfit-Bold': require('../assets/fonts/Outfit-Bold.ttf'),
    'JetBrainsMono-Regular': require('../assets/fonts/JetBrainsMono-Regular.ttf'),
    'JetBrainsMono-Bold': require('../assets/fonts/JetBrainsMono-Bold.ttf'),
    'OpenDyslexic-Regular': require('../assets/fonts/OpenDyslexic-Regular.otf'),
    'OpenDyslexic-Bold': require('../assets/fonts/OpenDyslexic-Bold.otf'),
  });

  const [dbReady, setDbReady] = useState(false);
  useEffect(() => {
    let active = true;
    void bootApp().finally(() => {
      if (active) setDbReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (fontsLoaded && dbReady) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, dbReady]);

  if (!fontsLoaded || !dbReady) return null;

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.bg },
          animation: 'fade',
        }}
      />
    </>
  );
}
