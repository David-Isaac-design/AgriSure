export interface WalletSignOptions {
  networkPassphrase?: string;
  publicKey?: string;
}

export interface WalletSignResult {
  signedXdr: string;
  hash?: string;
}

export interface WalletAdapter {
  readonly id: string;
  readonly name: string;
  connect(): Promise<string>;
  getPublicKey(): Promise<string>;
  signTransaction(
    xdr: string,
    options?: WalletSignOptions,
  ): Promise<WalletSignResult>;
}
