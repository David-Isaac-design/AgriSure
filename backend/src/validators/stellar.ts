import { StrKey } from "@stellar/stellar-sdk";

/** Validate Stellar account, contract, and muxed-account StrKeys. */
export function isValidStellarAddress(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return (
    StrKey.isValidEd25519PublicKey(value) ||
    StrKey.isValidContract(value) ||
    StrKey.isValidMed25519PublicKey(value)
  );
}

/** Stellar text memos are limited to 28 UTF-8 bytes, not 28 JS characters. */
export function isValidStellarMemo(value: unknown): value is string {
  return typeof value === "string" && Buffer.byteLength(value, "utf8") <= 28;
}
