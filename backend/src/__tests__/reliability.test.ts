import request from "supertest";
import express from "express";
import { createApp } from "../app";
import { TOKEN_CONFIG } from "../config/token";
import { ErrorCode } from "../errors/errorCodes";
import { idempotencyMiddleware } from "../middleware/idempotency";

// Mock redis
jest.mock("../lib/redis", () => {
  const store = new Map();
  return {
    redis: {
      get: jest.fn().mockImplementation(async (key) => store.get(key)),
      set: jest.fn().mockImplementation(async (key, value, ...options) => {
        if (options.includes("NX") && store.has(key)) return null;
        store.set(key, value);
        return "OK";
      }),
      del: jest.fn().mockImplementation(async (key) => Number(store.delete(key))),
    },
  };
});

// Mock auth middleware to skip auth
jest.mock("../middleware/auth.middleware", () => ({
  authMiddleware: (req: any, res: any, next: any) => {
    req.user = { walletAddress: "GBU...123" };
    next();
  },
}));

describe("Backend Reliability Layer", () => {
  const app = createApp();

  describe("Token Config", () => {
    it("should use cNGN as the default symbol", () => {
      expect(TOKEN_CONFIG.symbol).toBe("cNGN");
      expect(TOKEN_CONFIG.decimals).toBe(7);
    });
  });

  describe("Schema Validation", () => {
    it("should return VALIDATION_ERROR for invalid trade creation", async () => {
      const res = await request(app)
        .post("/trades")
        .send({
          amountUsdc: "invalid", // Invalid amount format
        });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe(ErrorCode.VALIDATION_ERROR);
      expect(res.body.details).toBeDefined();
    });

    it("returns not found for a trade ID that does not exist", async () => {
      const res = await request(app).get("/trades/not-a-uuid");

      expect(res.status).toBe(404);
    });
  });

  describe("Idempotency", () => {
    it("should return the same response for repeated requests with same Idempotency-Key", async () => {
      const idempotentApp = express();
      idempotentApp.use(express.json());
      idempotentApp.post("/resource", idempotencyMiddleware, (_req, res) => {
        res.status(201).json({ id: "created-once" });
      });
      const key = "test-idempotency-key";

      const res1 = await request(idempotentApp)
        .post("/resource")
        .set("Idempotency-Key", key)
        .send({ name: "deterministic" });

      expect(res1.headers["x-idempotency-cache"]).toBeUndefined();

      const res2 = await request(idempotentApp)
        .post("/resource")
        .set("Idempotency-Key", key)
        .send({ name: "deterministic" });

      expect(res2.status).toBe(res1.status);
      expect(res2.body).toEqual(res1.body);
      expect(res2.headers["x-idempotency-cache"]).toBe("HIT");
    });
  });

  describe("Error Format", () => {
    it("should return a consistent error format for 404s", async () => {
      const res = await request(app).get("/non-existent-route");

      expect(res.body).toHaveProperty("code");
      expect(res.body).toHaveProperty("message");
      expect(res.body).toHaveProperty("details");
    });
  });

  describe("Request ID", () => {
    it("should include X-Request-ID in response headers", async () => {
      const res = await request(app).get("/health");
      expect(res.headers["x-request-id"]).toBeDefined();
    });
  });
});
