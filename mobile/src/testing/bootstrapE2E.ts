import * as SecureStore from 'expo-secure-store';
import { LaunchArguments } from 'react-native-launch-arguments';
import { useAuthStore } from '../stores/authStore';
import { ONBOARDING_COMPLETED_KEY } from '../screens/OnboardingScreen';

/** Only called in an explicit debug E2E build; never in a release build. */
export async function bootstrapE2E(): Promise<boolean> {
  if (!__DEV__ || process.env.EXPO_PUBLIC_E2E !== 'true') return false;
  const args = LaunchArguments.value<Record<string, string | boolean>>();
  if (args.E2E_MODE !== true && args.E2E_MODE !== 'true') return false;
  await SecureStore.setItemAsync(ONBOARDING_COMPLETED_KEY, 'true');
  if (typeof args.E2E_MOCK_JWT === 'string' && args.E2E_MOCK_JWT.length > 0) {
    await useAuthStore.getState().setToken(args.E2E_MOCK_JWT);
    if (typeof args.E2E_MOCK_WALLET_ADDRESS === 'string') {
      useAuthStore.getState().setWalletAddress(args.E2E_MOCK_WALLET_ADDRESS);
    }
  } else {
    await useAuthStore.getState().clearAuth();
  }
  return true;
}
