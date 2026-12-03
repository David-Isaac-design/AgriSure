import express from "express";
import request from "supertest";
import type { Request, Response } from "express";

jest.mock("../lib/redis", () => {
  const values = new Map<string, string>();
  const locks = new Set<string>();

  return {
    redis: {
      get: jest.fn(async (key: string) => values.get(key) ?? null),
      set: jest.fn(async (key: string, value: string, ...args: unknown[]) => {
        if (args.includes("NX")) {
          if (locks.has(key)) return null;
          locks.add(key);
        }
        values.set(key, value);
        return "OK";
      }),
      del: jest.fn(async (key: string) => {
        values.delete(key);
        locks.delete(key);
        return 1;
      }),
    },
  };
});

import { idempotencyMiddleware } from "../middleware/idempotency";

describe("POST /trades idempotency", () => {
  const app = express();
  const createTrade = jest.fn((_req: Request, res: Response) =>
    res.status(201).json({ tradeId: "trade-123" }),
  );

  app.use(express.json());
  app.post("/trades", idempotencyMiddleware, createTrade);

  beforeEach(() => createTrade.mockClear());

  it("replays the original response for a duplicate key and body", async () => {
    const key = `same-${Date.now()}-${Math.random()}`;
    const payload = { sellerAddress: "GSELLER", amountUsdc: "100.00" };

    const first = await request(app)
      .post("/trades")
      .set("Idempotency-Key", key)
      .send(payload);
    const replay = await request(app)
      .post("/trades")
      .set("Idempotency-Key", key)
      .send(payload);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(first.status);
    expect(replay.body).toEqual(first.body);
    expect(replay.headers["x-idempotency-cache"]).toBe("HIT");
    expect(createTrade).toHaveBeenCalledTimes(1);
  });

  it("rejects reusing a key with a different body", async () => {
    const key = `different-${Date.now()}-${Math.random()}`;

    const first = await request(app)
      .post("/trades")
      .set("Idempotency-Key", key)
      .send({ sellerAddress: "GSELLER", amountUsdc: "100.00" });
    const conflict = await request(app)
      .post("/trades")
      .set("Idempotency-Key", key)
      .send({ sellerAddress: "GSELLER", amountUsdc: "200.00" });

    expect(first.status).toBe(201);
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toMatch(/different request body/i);
    expect(createTrade).toHaveBeenCalledTimes(1);
  });
});
