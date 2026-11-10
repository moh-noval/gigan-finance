import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore } from '../../stores/appStore';
import { useTheme } from '../../theme';

/**
 * Primary Bottom Navigation (flow.md Section 21):
 *  1. Home
 *  2. Kalender
 *  3. Tambah Transaksi
 *  4. Goals/Tabungan
 *  5. Pengaturan
 *
 * Respects `useSafeAreaInsets().bottom` so the tab bar always sits cleanly above
 * Android 3-button / gesture navigation bars and iOS home indicators.
 */
export default function TabsLayout(): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);

  if (!userId) return <Redirect href="/auth" />;
  if (!profile) return <Redirect href="/complete-profile" />;

  const bottomPad = Math.max(insets.bottom, 10);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Kalender',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: 'Tambah',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="add-circle" size={size + 4} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="goals"
        options={{
          title: 'Goals',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="flag" size={size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Pengaturan',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings" size={size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
