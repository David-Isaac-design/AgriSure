import { useEffect, useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainerRef } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityIndicator, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { useAuthStore } from './stores/authStore';
import {
  registerForPushNotifications,
  storePushTokenOnBackend,
  setupNotificationListeners,
  checkNotificationPermissions,
} from './services/notification.service';
import type { RootStackParamList } from './types/navigation';
import { AppNavigator } from './navigation/AppNavigator';
import type { NotificationData } from './services/notification.service';
import { CrashErrorBoundary } from './components/CrashErrorBoundary';
import OnboardingScreen, { ONBOARDING_COMPLETED_KEY } from './screens/OnboardingScreen';
import { useAttestationSync } from './hooks/useAttestationSync';
import { authApi } from './api/auth';

export default function App() {
  const { getToken, token, setRole } = useAuthStore();
  const [bootstrapped, setBootstrapped] = useState(false);
  const [onboardingSeen, setOnboardingSeen] = useState<boolean | null>(null);
  const navigationRef = useRef<NavigationContainerRef<RootStackParamList> | null>(null);

  // Upload queued driver attestations as soon as the device is online again.
  useAttestationSync(!!token);

  useEffect(() => {
    if (!token) {
      setRole(null);
      return;
    }

    let active = true;
    authApi.getPermissions()
      .then(({ isAdmin }) => {
        if (active) setRole(isAdmin ? 'admin' : 'user');
      })
      .catch(() => {
        if (active) setRole('user');
      });

    return () => {
      active = false;
    };
  }, [token, setRole]);

  useEffect(() => {
    const bootstrap = async () => {
      let isE2ELaunch = false;
      if (__DEV__ && process.env.EXPO_PUBLIC_E2E === 'true') {
        const { bootstrapE2E } = await import('./testing/bootstrapE2E');
        isE2ELaunch = await bootstrapE2E();
      }
      const [, seen] = await Promise.all([
        getToken(),
        SecureStore.getItemAsync(ONBOARDING_COMPLETED_KEY),
      ]);
      setOnboardingSeen(isE2ELaunch || seen === 'true');
      setBootstrapped(true);
    };
    bootstrap();
  }, [getToken]);

  useEffect(() => {
    if (!token) return;

    const setupNotifications = async () => {
      const hasPermission = await checkNotificationPermissions();
      if (!hasPermission) return;

      const pushToken = await registerForPushNotifications();
      if (pushToken) {
        await storePushTokenOnBackend(pushToken, token);
      }
    };

    setupNotifications();

    const unsubscribe = setupNotificationListeners((data: NotificationData) => {
      if (data.tradeId && navigationRef.current) {
        navigationRef.current.navigate('TradeDetail', { tradeId: data.tradeId });
      } else if (data.screen === 'WalletConnect' && navigationRef.current) {
        navigationRef.current.navigate('WalletConnect');
      }
    });

    return unsubscribe;
  }, [token]);

  if (!bootstrapped) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0f4f0' }}>
        <ActivityIndicator size="large" color="#2d6a2d" />
      </View>
    );
  }

  if (!onboardingSeen) {
    return (
      <CrashErrorBoundary>
        <SafeAreaProvider>
          <OnboardingScreen onDone={() => setOnboardingSeen(true)} />
        </SafeAreaProvider>
      </CrashErrorBoundary>
    );
  }

  return (
    <CrashErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AppNavigator isAuthenticated={!!token} />
          <StatusBar style="dark" />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </CrashErrorBoundary>
  );
}
