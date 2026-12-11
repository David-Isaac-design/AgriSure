/**
 * Smoke E2E suite — Amana Mobile
 *
 * Covers the critical happy-path navigation flow:
 *   1. App launches and shows WalletConnect screen
 *   2. Mock login → navigate to TradeList
 *   3. TradeList renders items; tap to open TradeDetail
 *   4. TradeDetail shows correct trade metadata
 *   5. Network error appears when the API is unavailable
 *
 * This suite runs against the Expo dev-client build on both Android emulator
 * and iOS simulator (see .detoxrc.cjs for device configs).
 *
 * The mock server (e2e/helpers/mockServer.ts) is started by this suite.
 */

import { device, element, by, expect as detoxExpect, waitFor } from 'detox';
import { mockAuthLaunchArgs } from './helpers/auth';
import { startMockServer, stopMockServer } from './helpers/mockServer';

const TIMEOUT = 15_000; // ms — generous for emulator cold-start
// The first iOS simulator launch on macos-26 took about 7 minutes in CI, and a
// later React Native reload exceeded Jest's default hook timeout. Keep the
// longer allowance on setup hooks; assertion waits stay at 15 sec.
const APP_LAUNCH_TIMEOUT_MS = 600_000;
let authenticatedRelaunchNeeded = false;

async function launchAuthenticatedApp(): Promise<void> {
  await device.launchApp({
    newInstance: true,
    launchArgs: {
      ...mockAuthLaunchArgs(),
      // Point the app's API base URL at the in-process mock server.
      // The app reads DETOX_API_URL (or E2E_API_BASE_URL) in e2e mode.
      E2E_API_BASE_URL: 'http://localhost:4001',
    },
    permissions: {
      notifications: 'YES',
    },
  });
}

// ---------------------------------------------------------------------------
// Suite setup / teardown
// ---------------------------------------------------------------------------

beforeAll(async () => {
  await startMockServer();
  await launchAuthenticatedApp();
}, APP_LAUNCH_TIMEOUT_MS);

beforeEach(async () => {
  if (authenticatedRelaunchNeeded) {
    await launchAuthenticatedApp();
    authenticatedRelaunchNeeded = false;
    return;
  }

  // Reset JS state between authenticated scenarios without repeatedly
  // restarting SpringBoard on the iOS simulator.
  await device.reloadReactNative();
}, APP_LAUNCH_TIMEOUT_MS);

afterAll(async () => {
  // Close the fixture server before simulator teardown, which can time out if
  // SpringBoard has crashed and otherwise keep Jest alive after failed tests.
  await stopMockServer();
  await device.terminateApp();
});

// ---------------------------------------------------------------------------
// Test 1 — App launches and shows the correct initial screen
// ---------------------------------------------------------------------------

describe('App launch', () => {
  it('shows TradeList screen when session token is present', async () => {
    // With mock JWT injected, the navigator renders TradeList as initial route.
    await waitFor(element(by.id('trade-list-screen')))
      .toExist()
      .withTimeout(TIMEOUT);
  });

  it('renders the Amana header on the trade list', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    // Filter tabs should be present.
    await detoxExpect(element(by.text('All'))).toBeVisible();
    await detoxExpect(element(by.text('Pending'))).toBeVisible();
  });
});

// ---------------------------------------------------------------------------
// Test 2 — WalletConnect screen (unauthenticated launch)
// ---------------------------------------------------------------------------

describe('WalletConnect screen', () => {
  it('shows Connect Wallet button on unauthenticated launch', async () => {
    // Relaunch without the mock JWT so the navigator starts at WalletConnect.
    await device.launchApp({
      newInstance: true,
      launchArgs: {
        E2E_API_BASE_URL: 'http://localhost:4001',
        E2E_MODE: 'true',
        // No E2E_MOCK_JWT — triggers unauthenticated initial route.
      },
    });
    authenticatedRelaunchNeeded = true;

    await waitFor(element(by.text('Connect Wallet')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    await waitFor(element(by.text('Amana')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
  });
});

// ---------------------------------------------------------------------------
// Test 3 — Trade list renders items and supports filter tabs
// ---------------------------------------------------------------------------

describe('Trade list navigation', () => {
  it('renders mock trade items from fixture server', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    // Mock server returns TRD-E2E-0001 with status IN_TRANSIT.
    await waitFor(element(by.id('trade-card-TRD-E2E-0001')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
  });

  it('taps status filter and updates list', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    // Tap "Active" filter tab.
    await element(by.text('Active')).tap();

    // The list re-renders — still visible (mock server returns same data).
    await waitFor(element(by.text('All')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
  });
});

// ---------------------------------------------------------------------------
// Test 4 — Trade detail screen
// ---------------------------------------------------------------------------

describe('Trade detail', () => {
  it('opens trade detail on card tap', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    // Tap the first trade card in the list.
    await element(by.id('trade-card-TRD-E2E-0001')).tap();

    // TradeDetail header must be visible.
    await waitFor(element(by.text('Trade Detail')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
    await element(by.id('trade-detail-scroll-view')).scrollTo('bottom');
    await waitFor(element(by.text('No timeline events yet.')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
  });

  it('shows trade status badge in detail screen', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    await element(by.id('trade-card-TRD-E2E-0001')).tap();

    await waitFor(element(by.text('Trade Detail')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    // Status badge — IN_TRANSIT fixture.
    await waitFor(element(by.text('In Transit')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
  });

  it('navigates back to trade list from detail screen', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    await element(by.id('trade-card-TRD-E2E-0001')).tap();

    await waitFor(element(by.text('Trade Detail')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    await element(by.text('← Back')).tap();

    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
  });
});

// ---------------------------------------------------------------------------
// Test 5 — Offline banner appears when network is unavailable
// ---------------------------------------------------------------------------

describe('Offline banner', () => {
  it('shows a network error when the API becomes unavailable', async () => {
    await waitFor(element(by.text('🌾 Trades')))
      .toBeVisible()
      .withTimeout(TIMEOUT);

    // Simulate network disconnect.
    // Disconnect the API transport; changing the cosmetic status bar does not
    // change networking on either simulator platform.
    await stopMockServer();
    // Trigger a refresh to surface the error/offline state.
    await element(by.id('trade-list')).swipe('down', 'fast', 0.5);

    // The AdminErrorBanner / offline text should appear. The exact text
    // depends on the error view the store surfaces — match partial text.
    await waitFor(element(by.id('admin-error-banner')))
      .toBeVisible()
      .withTimeout(TIMEOUT);
    await detoxExpect(
      element(by.text('You appear to be offline. Check your connection and try again.'))
    ).toBeVisible();

    // Restore network.
    await startMockServer();
  });
});
