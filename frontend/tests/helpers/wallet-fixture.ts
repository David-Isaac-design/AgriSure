import { test as base } from '@playwright/test';
export { expect, type Page } from '@playwright/test';

/** Exercise the real Freighter SDK's extension messaging protocol. */
export const test = base.extend<{ walletBridge: void; apiHealth: void }>({
  walletBridge: [async ({ page }, use) => {
    await page.addInitScript(() => {
      window.addEventListener('message', async (event) => {
        if (event.source !== window || event.data?.source !== 'FREIGHTER_EXTERNAL_MSG_REQUEST') return;
        const request = event.data;
        type Wallet = Record<string, (...args: string[]) => Promise<Record<string, unknown>>>;
        const wallet = (window as unknown as { freighter?: Wallet }).freighter;
        let result: Record<string, unknown> = {};
        switch (request.type) {
          case 'REQUEST_CONNECTION_STATUS':
            result = await wallet?.isConnected() ?? { isConnected: false }; break;
          case 'REQUEST_ALLOWED_STATUS':
            result = await wallet?.isAllowed() ?? { isAllowed: false }; break;
          case 'REQUEST_ACCESS':
          case 'REQUEST_PUBLIC_KEY': {
            const address = await wallet?.getAddress();
            result = { publicKey: address?.address ?? '' }; break;
          }
          case 'SUBMIT_BLOB':
            result = { signedBlob: 'signed-message', signerAddress: request.accountToSign }; break;
          case 'SUBMIT_TRANSACTION':
            result = { signedTransaction: request.transactionXdr }; break;
          case 'REQUEST_NETWORK_DETAILS':
            result = { networkDetails: { network: 'TESTNET', networkPassphrase: 'Test SDF Network ; September 2015' } }; break;
        }
        window.postMessage({
          source: 'FREIGHTER_EXTERNAL_MSG_RESPONSE',
          // Freighter 6 uses this spelling in its response correlation field.
          messagedId: request.messageId,
          ...result,
        }, window.location.origin);
      });
    });
    await use();
  }, { auto: true }],
  apiHealth: [async ({ page }, use) => {
    await page.route('http://localhost:4000/health', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":"ok"}' }),
    );
    await use();
  }, { auto: true }],
});
