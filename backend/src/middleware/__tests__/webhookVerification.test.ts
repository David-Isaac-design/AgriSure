import type { NextFunction, Request, Response } from "express";
import {
  computeWebhookSignature,
  verifyWebhookSignature,
} from "../webhookVerification";

function makeRequest(
  provider = "acme",
  headers: Record<string, string | undefined> = {},
  rawBody?: Buffer,
) {
  return {
    params: { provider },
    rawBody,
    get: (name: string) => headers[name],
  } as unknown as Request & { rawBody?: Buffer };
}

function makeResponse() {
  const response = {
    status: jest.fn(),
    json: jest.fn(),
  };
  response.status.mockReturnValue(response);
  return response as unknown as Response & typeof response;
}

describe("webhook signature verification", () => {
  const originalSecrets = process.env.INBOUND_WEBHOOK_SECRETS;
  const originalTolerance = process.env.INBOUND_WEBHOOK_TOLERANCE_SECONDS;
  const now = Math.floor(Date.now() / 1000);

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalSecrets === undefined) delete process.env.INBOUND_WEBHOOK_SECRETS;
    else process.env.INBOUND_WEBHOOK_SECRETS = originalSecrets;
    if (originalTolerance === undefined) delete process.env.INBOUND_WEBHOOK_TOLERANCE_SECONDS;
    else process.env.INBOUND_WEBHOOK_TOLERANCE_SECONDS = originalTolerance;
  });

  it("returns unavailable when provider secrets are absent or malformed", () => {
    delete process.env.INBOUND_WEBHOOK_SECRETS;
    const response = makeResponse();
    verifyWebhookSignature(makeRequest(), response, jest.fn());
    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith({ error: "missing_secret" });

    process.env.INBOUND_WEBHOOK_SECRETS = "{";
    const malformedResponse = makeResponse();
    verifyWebhookSignature(makeRequest(), malformedResponse, jest.fn());
    expect(malformedResponse.status).toHaveBeenCalledWith(503);
  });

  it.each([
    [{}, 401, "missing_signature"],
    [{ "X-Webhook-Signature": "sig" }, 401, "missing_timestamp"],
    [{ "X-Webhook-Signature": "sig", "X-Webhook-Timestamp": "1.2" }, 400, "malformed_timestamp"],
  ])("rejects invalid headers", (headers, status, error) => {
    process.env.INBOUND_WEBHOOK_SECRETS = JSON.stringify({ acme: "secret" });
    const response = makeResponse();
    verifyWebhookSignature(makeRequest("acme", headers), response, jest.fn());
    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith({ error });
  });

  it("rejects stale timestamps, missing raw bodies, and invalid signatures", () => {
    process.env.INBOUND_WEBHOOK_SECRETS = JSON.stringify({ acme: "secret" });
    const stale = makeResponse();
    verifyWebhookSignature(
      makeRequest("acme", {
        "X-Webhook-Signature": "sig",
        "X-Webhook-Timestamp": String(now - 1000),
      }),
      stale,
      jest.fn(),
    );
    expect(stale.json).toHaveBeenCalledWith({ error: "stale_timestamp" });

    const noBody = makeResponse();
    verifyWebhookSignature(
      makeRequest("acme", {
        "X-Webhook-Signature": "sig",
        "X-Webhook-Timestamp": String(now),
      }),
      noBody,
      jest.fn(),
    );
    expect(noBody.json).toHaveBeenCalledWith({ error: "missing_raw_body" });

    const invalid = makeResponse();
    verifyWebhookSignature(
      makeRequest(
        "acme",
        {
          "X-Webhook-Signature": "0",
          "X-Webhook-Timestamp": String(now),
        },
        Buffer.from("payload"),
      ),
      invalid,
      jest.fn(),
    );
    expect(invalid.json).toHaveBeenCalledWith({ error: "invalid_signature" });
  });

  it("accepts a signature from a rotated secret and calls next", () => {
    const body = Buffer.from('{"event":"paid"}');
    const timestamp = String(now);
    process.env.INBOUND_WEBHOOK_SECRETS = JSON.stringify({
      Acme: "old-secret, current-secret",
    });
    process.env.INBOUND_WEBHOOK_TOLERANCE_SECONDS = "600";
    const signature = computeWebhookSignature("current-secret", timestamp, body).toUpperCase();
    const next: NextFunction = jest.fn();

    verifyWebhookSignature(
      makeRequest(
        "ACME",
        {
          "X-Webhook-Signature": ` ${signature} `,
          "X-Webhook-Timestamp": timestamp,
        },
        body,
      ),
      makeResponse(),
      next,
    );

    expect(next).toHaveBeenCalledTimes(1);
    expect(computeWebhookSignature("secret", timestamp, body)).toMatch(/^[a-f0-9]{64}$/);
  });
});
