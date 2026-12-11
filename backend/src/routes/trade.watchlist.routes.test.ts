import express from "express";
import request from "supertest";
import { createTradeWatchlistRouter } from "./trade.watchlist.routes";

jest.mock("../middleware/auth.middleware", () => ({
  authMiddleware: (req: any, res: any, next: any) => {
    if (req.headers.authorization !== "Bearer valid-token") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    req.user = { walletAddress: "GTESTBUYER" };
    next();
  },
}));

function buildApp(authenticated = true) {
  const prisma = {
    trade: {
      findUnique: jest.fn(async ({ where }: { where: { tradeId: string } }) => {
        if (where.tradeId === "missing") return null;
        return {
          tradeId: where.tradeId,
          buyerAddress: where.tradeId === "private" ? "GOTHER" : "GTESTBUYER",
          sellerAddress: "GSELLER",
        };
      }),
    },
    userWatchlist: {
      upsert: jest.fn(async ({ create }: { create: object }) => ({ id: 1, ...create })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
      findMany: jest.fn(async () => [
        { trade: { tradeId: "trade-1", status: "FUNDED" }, createdAt: new Date("2026-01-01T00:00:00.000Z") },
      ]),
    },
  };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (authenticated) req.headers.authorization = "Bearer valid-token";
    next();
  });
  app.use("/trades", createTradeWatchlistRouter(prisma as never));
  return { app, prisma };
}

describe("trade.watchlist.routes", () => {
  it("requires authentication", async () => {
    const { app } = buildApp(false);
    const response = await request(app).post("/trades/trade-1/watch");
    expect(response.status).toBe(401);
  });

  it("returns 404 when the trade does not exist", async () => {
    const { app } = buildApp();
    const response = await request(app).post("/trades/missing/watch");
    expect(response.status).toBe(404);
  });

  it("prevents a non-party from watching a trade", async () => {
    const { app } = buildApp();
    const response = await request(app).post("/trades/private/watch");
    expect(response.status).toBe(403);
  });

  it("adds a watch for a trade party", async () => {
    const { app, prisma } = buildApp();
    const response = await request(app).post("/trades/trade-1/watch");
    expect(response.status).toBe(201);
    expect(prisma.userWatchlist.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: { userAddress: "gtestbuyer", tradeId: "trade-1" },
    }));
  });

  it("removes a watch for a trade party", async () => {
    const { app, prisma } = buildApp();
    const response = await request(app).delete("/trades/trade-1/watch");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ removed: true });
    expect(prisma.userWatchlist.deleteMany).toHaveBeenCalledWith({
      where: { userAddress: "gtestbuyer", tradeId: "trade-1" },
    });
  });

  it("returns the watched trades with their watch timestamps", async () => {
    const { app } = buildApp();
    const response = await request(app).get("/trades/watched");
    expect(response.status).toBe(200);
    expect(response.body.items).toEqual([
      expect.objectContaining({ tradeId: "trade-1", watchedAt: "2026-01-01T00:00:00.000Z" }),
    ]);
  });
});
