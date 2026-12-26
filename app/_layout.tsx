import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { db } from '../data/sqliteRepository';
import { getRepository, setRepository } from '../data/repositoryProvider';
import { useProgressStore } from '../store/progressStore';
import { loadSounds } from '../engine/audio';
import { Colors, FontFamily, FontSize } from '../constants/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

let bootPromise: Promise<void> | null = null;

function bootApp(): Promise<void> {
  if (!bootPromise) {
    bootPromise = (async () => {
      try {
        setRepository(db);
        await getRepository().initialize();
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
      >
        <Stack.Screen
          name="high-scores"
          options={{
            headerShown: true,
            title: 'My High Scores',
            headerStyle: { backgroundColor: Colors.bg },
            headerTintColor: Colors.offWhite,
            headerTitleStyle: { fontFamily: FontFamily.headingMedium, fontSize: FontSize.md },
            headerShadowVisible: false,
          }}
        />
      </Stack>
    </>
  );
}
