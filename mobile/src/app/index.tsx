import { Redirect } from 'expo-router';
import React from 'react';
import { useAppStore } from '../stores/appStore';

/**
 * Entry gate that routes the user according to registration & session state
 * (flow.md Sections 3.A & 22).
 */
export default function IndexGate(): React.JSX.Element {
  const userId = useAppStore((s) => s.userId);
  const profile = useAppStore((s) => s.profile);

  // Immediately show Login screen first after splash screen when not authenticated
  if (!userId) {
    return <Redirect href="/auth" />;
  }

  if (!profile) {
    return <Redirect href="/complete-profile" />;
  }

  return <Redirect href="/(tabs)" />;
}

