/** @type {import('detox/internals').DetoxConfig} */
module.exports = {
  testRunner: {
    args: {
      $0: 'jest',
      config: 'e2e/jest.config.cjs',
    },
    jest: {
      // macos-26 cold Detox launches took about seven minutes; cap that setup
      // wait without extending the timeouts for individual test assertions.
      setupTimeout: 600_000,
    },
  },

  artifacts: {
    rootDir: '.detox-artifacts',
    plugins: {
      // Capture screenshots on failure — reviewed in CI as build artifacts.
      screenshot: {
        enabled: true,
        shouldTakeAutomaticSnapshots: true,
        keepOnlyFailedTestsArtifacts: true,
        takeWhen: {
          testDone: true,
          testFailed: true,
        },
      },
      // Retain logs on failure.
      log: {
        enabled: true,
        keepOnlyFailedTestsArtifacts: true,
      },
      // Record a video clip on failure.
      video: {
        enabled: process.env.CI === 'true',
        keepOnlyFailedTestsArtifacts: true,
      },
    },
  },

  apps: {
    'ios.debug': {
      type: 'ios.app',
      // Built by: cd mobile && pnpm prebuild && xcodebuild -workspace ios/Amana.xcworkspace ...
      // In CI this points to the EAS dev-client build artifact path.
      binaryPath: 'ios/build/Build/Products/Debug-iphonesimulator/AmanaE2E.app',
      build:
        'xcodebuild -workspace ios/AmanaE2E.xcworkspace -scheme AmanaE2E -configuration Debug -sdk iphonesimulator -derivedDataPath ios/build',
    },
    'android.debug': {
      type: 'android.apk',
      binaryPath: 'android/app/build/outputs/apk/debug/app-debug.apk',
      build:
        'cd android && ./gradlew assembleDebug assembleAndroidTest -DtestBuildType=debug',
      reversePorts: [
        8081,
        // Forward device port 4001 → host 4001 so the in-process mock server
        // is reachable as http://localhost:4001 from inside the emulator.
        4001,
      ],
    },
  },

  devices: {
    simulator: {
      type: 'ios.simulator',
      device: process.env.SIMULATOR_UDID
        ? { id: process.env.SIMULATOR_UDID }
        : { type: 'iPhone 15' },
    },
    emulator: {
      type: 'android.emulator',
      device: {
        // Minimum supported Android version — see docs/DEVICE_MATRIX.md.
        avdName: 'Pixel_2_API_34_AOSP',
      },
    },
  },

  configurations: {
    'ios.sim.debug': {
      device: 'simulator',
      app: 'ios.debug',
    },
    'android.emu.debug': {
      device: 'emulator',
      app: 'android.debug',
    },
  },
};
