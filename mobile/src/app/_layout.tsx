import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BloomingSplashScreen } from '../components/common/GiganLogo';
import { ToastHost } from '../components/common/UIPrimitives';
import { UpdatePromptModal } from '../components/common/UpdatePromptModal';
import { getDb } from '../database/client';
import { useAutoSync } from '../hooks/useAutoSync';
import { supabase } from '../services/supabase/client';
import { checkForAppUpdate } from '../services/updates/updateService';
import { useAppStore } from '../stores/appStore';
import { useTheme } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TIMEOUT')), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Root application layout (flow.md Section 22):
 *  1. Hides native Splash Screen promptly and shows a responsive loading indicator
 *  2. Initialises SQLite and runs pending migrations
 *  3. Restores Supabase session, profile, and last active workspace (with safety timeout so it never hangs)
 *  4. Checks app update configuration in the background without blocking startup
 */
export default function RootLayout(): React.JSX.Element {
  const { colors, dark } = useTheme();
  const initialized = useAppStore((s) => s.initialized);
  const bootstrapSession = useAppStore((s) => s.bootstrapSession);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const [minSplashDone, setMinSplashDone] = useState(false);

  useAutoSync();

  useEffect(() => {
    let mounted = true;
    SplashScreen.hideAsync().catch(() => undefined);

    const splashTimer = setTimeout(() => {
      if (mounted) setMinSplashDone(true);
    }, 2200);

    (async () => {
      try {
        await withTimeout(getDb(), 4000);
        await withTimeout(bootstrapSession(), 5000);
      } catch {
        if (mounted) {
          useAppStore.setState({ initialized: true });
        }
      }
      const upd = await checkForAppUpdate().catch(() => null);
      if (mounted && upd && upd.decision !== 'none') {
        setUpdateStatus(upd.decision, upd.remoteInfo);
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void bootstrapSession();
    });

    return () => {
      mounted = false;
      clearTimeout(splashTimer);
      sub.subscription.unsubscribe();
    };
  }, [bootstrapSession, setUpdateStatus]);

  if (!initialized || !minSplashDone) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <BloomingSplashScreen />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="privacy" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ title: 'Masuk / Daftar' }} />
        <Stack.Screen name="complete-profile" options={{ title: 'Lengkapi Biodata' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="day/[date]" options={{ title: 'Detail Tanggal' }} />
        <Stack.Screen name="transaction/[id]" options={{ title: 'Detail Transaksi' }} />
        <Stack.Screen name="categories" options={{ title: 'Manajemen Kategori' }} />
        <Stack.Screen name="spreadsheet" options={{ title: 'Google Spreadsheet' }} />
        <Stack.Screen name="family" options={{ title: 'Workspace & Keluarga' }} />
        <Stack.Screen name="scan-receipt" options={{ title: 'AI Scan Struk Belanja' }} />
        <Stack.Screen name="reports" options={{ title: 'Laporan Keuangan' }} />
        <Stack.Screen name="sync" options={{ title: 'Sinkronisasi Data' }} />
      </Stack>
      <UpdatePromptModal />
      <ToastHost />
    </SafeAreaProvider>
  );
}
