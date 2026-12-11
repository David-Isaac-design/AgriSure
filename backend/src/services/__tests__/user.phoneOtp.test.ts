import { createCipheriv, createDecipheriv, createHmac } from "crypto";

jest.mock("../../lib/supabase", () => ({ getSupabaseClient: jest.fn() }));
jest.mock("../smsService", () => ({ sendSms: jest.fn() }));
jest.mock("@stellar/stellar-sdk", () => ({
  StrKey: { isValidEd25519PublicKey: jest.fn((address: string) => address.startsWith("G")) },
}));

import { getSupabaseClient } from "../../lib/supabase";
import { ErrorCode } from "../../errors/errorCodes";
import { sendSms } from "../smsService";
import { sendPhoneOtp, verifyPhoneOtp } from "../user.service";

const mockedGetSupabaseClient = jest.mocked(getSupabaseClient);
const mockedSendSms = jest.mocked(sendSms);
const address = "GTESTADDRESS";
const normalizedAddress = address.toLowerCase();
const encryptionKey = "a".repeat(64);
const otpSecret = "otp-test-secret";

function configureSupabase(responses: unknown[]) {
  const query: Record<string, unknown> & { then: jest.Mock } = {
    then: jest.fn((resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(responses.shift()).then(resolve, reject)),
  };
  for (const method of ["select", "eq", "gte", "insert", "is", "order", "limit", "update", "single", "maybeSingle"]) {
    query[method] = jest.fn(() => query);
  }
  const client = { from: jest.fn(() => query) };
  mockedGetSupabaseClient.mockReturnValue(client as never);
  return { client, query };
}

function encryptedPhone(phone: string): string {
  const iv = Buffer.alloc(12, 7);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(encryptionKey, "hex"), iv);
  const encrypted = Buffer.concat([cipher.update(phone, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptPhone(payload: string): string {
  const [ivHex, tagHex, encryptedHex] = payload.split(":");
  if (!ivHex || !tagHex || !encryptedHex) throw new Error("Malformed encrypted phone payload");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(encryptionKey, "hex"),
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

function otpHash(code: string): string {
  return createHmac("sha256", otpSecret)
    .update(`${normalizedAddress}:${code}`)
    .digest("hex");
}

describe("phone OTP security and lifecycle", () => {
  const originalOtpSecret = process.env.OTP_SECRET;
  const originalEncryptionKey = process.env.PHONE_ENCRYPTION_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.OTP_SECRET = otpSecret;
    process.env.PHONE_ENCRYPTION_KEY = encryptionKey;
    mockedSendSms.mockResolvedValue(true);
  });

  afterAll(() => {
    if (originalOtpSecret === undefined) delete process.env.OTP_SECRET;
    else process.env.OTP_SECRET = originalOtpSecret;
    if (originalEncryptionKey === undefined) delete process.env.PHONE_ENCRYPTION_KEY;
    else process.env.PHONE_ENCRYPTION_KEY = originalEncryptionKey;
  });

  it("stores only a keyed OTP digest and encrypted E.164 phone data", async () => {
    const { client, query } = configureSupabase([
      { count: 0, error: null },
      { error: null },
    ]);
    const randomInt = jest.spyOn(require("crypto"), "randomInt").mockReturnValue(123456);

    await expect(sendPhoneOtp(address, "0803 123-4567")).resolves.toMatchObject({ sent: true });

    const inserted = (query.insert as jest.Mock).mock.calls[0][0];
    expect(inserted.address).toBe(normalizedAddress);
    expect(inserted.code_hash).toBe(otpHash("123456"));
    expect(inserted.code_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(inserted.code_hash).not.toBe("123456");
    expect(inserted.phone_encrypted).toMatch(/^[a-f0-9]+:[a-f0-9]+:[a-f0-9]+$/);
    expect(decryptPhone(inserted.phone_encrypted)).toBe("+2348031234567");
    expect(inserted.phone_encrypted).not.toBe("+2348031234567");
    expect(mockedSendSms).toHaveBeenCalledWith(
      "+2348031234567",
      expect.stringContaining("123456"),
    );
    expect(client.from).toHaveBeenCalledWith("phone_otps");
    randomInt.mockRestore();
  });

  it("rejects invalid addresses and phone numbers before accessing storage", async () => {
    await expect(sendPhoneOtp("invalid", "08031234567")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
    });
    await expect(sendPhoneOtp(address, "not-a-phone")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
      message: "Invalid phone number",
    });
    expect(mockedGetSupabaseClient).not.toHaveBeenCalled();
  });

  it("enforces send limits and reports storage or SMS failures", async () => {
    configureSupabase([{ count: 3, error: null }]);
    await expect(sendPhoneOtp(address, "08031234567")).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMIT_EXCEEDED,
    });

    configureSupabase([{ count: null, error: { message: "db" } }]);
    await expect(sendPhoneOtp(address, "08031234567")).rejects.toMatchObject({
      code: ErrorCode.INFRA_ERROR,
      message: "Failed to check OTP rate limit",
    });

    configureSupabase([{ count: 0, error: null }, { error: { message: "db" } }]);
    await expect(sendPhoneOtp(address, "08031234567")).rejects.toMatchObject({
      code: ErrorCode.INFRA_ERROR,
      message: "Failed to create OTP",
    });

    configureSupabase([{ count: 0, error: null }, { error: null }]);
    mockedSendSms.mockRejectedValueOnce(new Error("provider unavailable"));
    await expect(sendPhoneOtp(address, "08031234567")).rejects.toMatchObject({
      code: ErrorCode.INFRA_ERROR,
      statusCode: 503,
      message: "OTP send failed",
    });
  });

  it("verifies a correct OTP, consumes it, and stores encrypted verified contact data", async () => {
    const phone = "+2348031234567";
    const updatedUser = { address: normalizedAddress, phone_verified: true };
    const { client, query } = configureSupabase([
      { count: 0, error: null },
      { error: null },
      {
        data: {
          id: "otp-1",
          attempts: 0,
          code_hash: otpHash("123456"),
          phone_encrypted: encryptedPhone(phone),
          expires_at: new Date(Date.now() + 60_000).toISOString(),
        },
        error: null,
      },
      { error: null },
      { data: updatedUser, error: null },
    ]);

    await expect(verifyPhoneOtp(address, "123456")).resolves.toEqual({
      phoneVerified: true,
      address: normalizedAddress,
    });
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ consumed_at: expect.any(String) }));
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({
      phone_verified: true,
      phone_encrypted: expect.not.stringContaining(phone),
    }));
    expect(client.from).toHaveBeenNthCalledWith(5, "users");
  });

  it("rejects malformed or over-limit verification attempts", async () => {
    await expect(verifyPhoneOtp("invalid", "123456")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
    });
    await expect(verifyPhoneOtp(address, "12345")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
    });

    configureSupabase([{ count: 10, error: null }]);
    await expect(verifyPhoneOtp(address, "123456")).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMIT_EXCEEDED,
    });

    configureSupabase([{ count: null, error: { message: "db" } }]);
    await expect(verifyPhoneOtp(address, "123456")).rejects.toMatchObject({
      code: ErrorCode.INFRA_ERROR,
      message: "Failed to check verify rate limit",
    });
  });

  it("rejects missing, expired, exhausted, and mismatched OTPs", async () => {
    configureSupabase([
      { count: 0, error: null }, { error: null }, { data: null, error: null },
    ]);
    await expect(verifyPhoneOtp(address, "123456")).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
    });

    const expired = {
      id: "otp-expired", attempts: 0, code_hash: otpHash("123456"),
      phone_encrypted: encryptedPhone("+2348031234567"),
      expires_at: new Date(Date.now() - 1_000).toISOString(),
    };
    configureSupabase([{ count: 0, error: null }, { error: null }, { data: expired, error: null }]);
    await expect(verifyPhoneOtp(address, "123456")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
      message: "OTP has expired",
    });

    configureSupabase([
      { count: 0, error: null }, { error: null },
      { data: { ...expired, attempts: 5, expires_at: new Date(Date.now() + 60_000).toISOString() }, error: null },
    ]);
    await expect(verifyPhoneOtp(address, "123456")).rejects.toMatchObject({
      code: ErrorCode.RATE_LIMIT_EXCEEDED,
      message: "OTP attempt limit exceeded",
    });

    const { query } = configureSupabase([
      { count: 0, error: null }, { error: null },
      { data: { ...expired, attempts: 1, expires_at: new Date(Date.now() + 60_000).toISOString() }, error: null },
      { error: null },
    ]);
    await expect(verifyPhoneOtp(address, "654321")).rejects.toMatchObject({
      code: ErrorCode.VALIDATION_ERROR,
      message: "Invalid OTP",
    });
    expect(query.update).toHaveBeenCalledWith({ attempts: 2 });
  });
});
