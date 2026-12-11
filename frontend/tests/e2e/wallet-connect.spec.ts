import { expect, test, type Page } from '../helpers/wallet-fixture';

const BUYER_ADDRESS = 'GDNM7WSJ7VIUVK2TSZ2OQES5XR2663TZEIBFXRDT56B5IRLHERVWSXMU';

function testJwt(walletAddress: string) {
  const payload = {
    exp: Math.floor(Date.now() / 1000) + 60 * 60,
    walletAddress,
  };
  return [
    Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify(payload)).toString('base64url'),
    'e2e',
  ].join('.');
}

async function seedAuthenticatedWallet(page: Page, address = BUYER_ADDRESS) {
  await page.addInitScript(
    ({ token, addr }) => {
      window.sessionStorage.setItem('amana_jwt', token);
      const freighter = {
        isConnected: async () => ({ isConnected: true }),
        isAllowed: async () => ({ isAllowed: true }),
        getAddress: async () => ({ address: addr }),
        requestAccess: async () => ({ address: addr }),
        signMessage: async () => ({ signedMessage: 'signed-message' }),
        signTransaction: async (xdr: string) => ({ signedTxXdr: `signed-${xdr}` }),
      };
      Object.assign(window, { freighter, freighterApi: freighter });
    },
    { token: testJwt(address), addr: address },
  );
}

test.describe('Wallet Connection Flow', () => {
  test('offers wallet connection on the public trades page', async ({ page }) => {
    await page.goto('/trades');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(/\/trades$/);
    await expect(page.getByRole('button', { name: 'Connect Wallet', exact: true }).first()).toBeVisible();
  });

  test('connects wallet via Freighter and stores JWT', async ({ page }) => {
    await page.addInitScript(
      ({ addr }) => {
        const freighter = {
          isConnected: async () => ({ isConnected: false }),
          isAllowed: async () => ({ isAllowed: false }),
          getAddress: async () => ({ address: addr }),
          requestAccess: async () => ({ address: addr }),
          signMessage: async () => ({ signedMessage: 'signed-message' }),
          signTransaction: async (xdr: string) => ({ signedTxXdr: `signed-${xdr}` }),
        };
        Object.assign(window, { freighter, freighterApi: freighter });
      },
      { addr: BUYER_ADDRESS },
    );

    await page.route('http://localhost:4000/api/v1/auth/challenge', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ challenge: 'sign-this-message', expiresAt: Date.now() + 60000 }),
      });
    });

    await page.route('http://localhost:4000/api/v1/auth/verify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ token: testJwt(BUYER_ADDRESS) }),
      });
    });

    await page.goto('/vault');
    await page.getByRole('button', { name: 'Connect Freighter', exact: true }).click();
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem('amana_jwt'))).toBeTruthy();
  });

  test('shows wallet address when connected', async ({ page }) => {
    await seedAuthenticatedWallet(page);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: `Copy wallet address ${BUYER_ADDRESS}`, exact: true })).toBeVisible();
  });
});
