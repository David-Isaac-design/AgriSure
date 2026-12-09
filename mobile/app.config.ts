import type { ExpoConfig } from 'expo/config';

// Deep-link scheme + universal/app-link hosts. Keep in step with
// src/constants/links.ts and frontend/public/.well-known/* (issue #261).
const APP_SCHEME = 'amanavault';
const LINK_HOSTS = ['amanavault.app', 'www.amanavault.app'];

// Build variant is injected per EAS profile (see eas.json). Defaults to
// development for local `expo start` runs.
const APP_VARIANT = process.env.APP_VARIANT ?? 'development';
const IS_PRODUCTION = APP_VARIANT === 'production';
const IS_E2E = APP_VARIANT === 'e2e';

const config: ExpoConfig = {
  name: IS_E2E ? 'AmanaE2E' : IS_PRODUCTION ? 'Amana' : `Amana (${APP_VARIANT})`,
  slug: 'amana-mobile',
  version: '0.1.0',
  scheme: APP_SCHEME,
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  entryPoint: './src/index.tsx',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.amana.mobile',
    associatedDomains: LINK_HOSTS.map((h) => `applinks:${h}`),
  },
  android: {
    package: 'com.amana.mobile',
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: LINK_HOSTS.flatMap((host) => [
          { scheme: 'https', host, pathPrefix: '/trades' },
          { scheme: 'https', host, pathPrefix: '/disputes' },
        ]),
        category: ['BROWSABLE', 'DEFAULT'],
      },
      {
        action: 'VIEW',
        data: [{ scheme: APP_SCHEME }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  plugins: [
    ...(IS_E2E ? ['./plugins/withDetox.cjs'] : []),
    'expo-secure-store',
    'expo-notifications',
    'expo-localization',
    'expo-sqlite',
    'expo-status-bar',
    [
      'expo-image-picker',
      {
        cameraPermission: 'Amana uses the camera so you can photograph produce for your listings.',
        photosPermission: 'Amana accesses your photos so you can add pictures to your listings.',
      },
    ],
    [
      'expo-local-authentication',
      {
        faceIDPermission: 'Amana uses Face ID to protect trade confirmations and settlement approvals.',
      },
    ],
  ],
};

export default config;
