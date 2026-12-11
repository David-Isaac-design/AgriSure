import * as SecureStore from 'expo-secure-store';
import { LaunchArguments } from 'react-native-launch-arguments';
import { bootstrapE2E } from '../bootstrapE2E';
import { useAuthStore } from '../../stores/authStore';

jest.mock('react-native-launch-arguments', () => ({ LaunchArguments: { value: jest.fn() } }), { virtual: true });
jest.mock('../../screens/OnboardingScreen', () => ({ ONBOARDING_COMPLETED_KEY: 'amana_onboarding_completed' }));
jest.mock('../../stores/authStore', () => ({ useAuthStore: { getState: jest.fn() } }));

const setToken = jest.fn();
const setWalletAddress = jest.fn();
const clearAuth = jest.fn();
const originalDev = __DEV__;
const originalMode = process.env.EXPO_PUBLIC_E2E;
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(globalThis, { __DEV__: true });
  process.env.EXPO_PUBLIC_E2E = 'true';
  (useAuthStore.getState as jest.Mock).mockReturnValue({ setToken, setWalletAddress, clearAuth });
  (LaunchArguments.value as jest.Mock).mockReturnValue({ E2E_MODE: 'true', E2E_MOCK_JWT: 'fixture-token', E2E_MOCK_WALLET_ADDRESS: 'fixture-address' });
});
afterEach(() => {
  Object.assign(globalThis, { __DEV__: originalDev });
  if (originalMode === undefined) delete process.env.EXPO_PUBLIC_E2E;
  else process.env.EXPO_PUBLIC_E2E = originalMode;
});

test('cannot seed authentication in a release build', async () => {
  Object.assign(globalThis, { __DEV__: false });
  await expect(bootstrapE2E()).resolves.toBe(false);
  expect(LaunchArguments.value).not.toHaveBeenCalled();
  expect(setToken).not.toHaveBeenCalled();
});
test('requires an explicit E2E build and launch', async () => {
  delete process.env.EXPO_PUBLIC_E2E;
  await expect(bootstrapE2E()).resolves.toBe(false);
  expect(LaunchArguments.value).not.toHaveBeenCalled();
  process.env.EXPO_PUBLIC_E2E = 'true';
  (LaunchArguments.value as jest.Mock).mockReturnValue({});
  await expect(bootstrapE2E()).resolves.toBe(false);
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  expect(setToken).not.toHaveBeenCalled();
});
test('seeds the fixture session before app bootstrap', async () => {
  await expect(bootstrapE2E()).resolves.toBe(true);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('amana_onboarding_completed', 'true');
  expect(setToken).toHaveBeenCalledWith('fixture-token');
  expect(setWalletAddress).toHaveBeenCalledWith('fixture-address');
});
test('accepts Android launch arguments parsed as booleans', async () => {
  (LaunchArguments.value as jest.Mock).mockReturnValue({
    E2E_MODE: true,
    E2E_MOCK_JWT: 'fixture-token',
    E2E_MOCK_WALLET_ADDRESS: 'fixture-address',
  });

  await expect(bootstrapE2E()).resolves.toBe(true);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('amana_onboarding_completed', 'true');
  expect(setToken).toHaveBeenCalledWith('fixture-token');
});
test('clears an earlier session for an unauthenticated launch', async () => {
  (LaunchArguments.value as jest.Mock).mockReturnValue({ E2E_MODE: 'true' });
  await expect(bootstrapE2E()).resolves.toBe(true);
  expect(clearAuth).toHaveBeenCalledTimes(1);
  expect(setToken).not.toHaveBeenCalled();
});
