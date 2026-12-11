import express from "express";
import request from "supertest";
import {
  DisputeEvidenceTradeNotFoundError,
  DisputeEvidenceAccessDeniedError,
  TradeNotDisputedError,
} from "../../services/trade.evidence.service";
import { createTradeEvidenceRouter } from "../trade.evidence.routes";

jest.mock("../../middleware/auth.middleware", () => ({
  authMiddleware: (req: any, res: any, next: any) => {
    if (req.headers.authorization !== "Bearer valid-token") {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    req.user = { walletAddress: "GTESTBUYER" };
    next();
  },
}));

function buildApp(list: jest.Mock) {
  const app = express();
  app.use(express.json());
  app.use("/trades", createTradeEvidenceRouter({ list } as never));
  return app;
}

describe("trade.evidence.routes", () => {
  let list: jest.Mock;

  beforeEach(() => {
    list = jest.fn();
  });

  it("requires authentication", async () => {
    const response = await request(buildApp(list)).get("/trades/trade-1/evidence");
    expect(response.status).toBe(401);
  });

  it("returns paginated evidence for a trade party", async () => {
    const payload = { items: [{ id: "video:1", type: "video" }], pagination: { page: 1, limit: 10, total: 1, totalPages: 1 } };
    list.mockResolvedValue(payload);
    const response = await request(buildApp(list))
      .get("/trades/trade-1/evidence")
      .set("Authorization", "Bearer valid-token")
      .query({ page: "1", limit: "10" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(payload);
    expect(list).toHaveBeenCalledWith("trade-1", "GTESTBUYER", { type: undefined, page: 1, limit: 10 });
  });

  it.each([
    [new DisputeEvidenceTradeNotFoundError(), 404],
    [new DisputeEvidenceAccessDeniedError(), 403],
    [new TradeNotDisputedError(), 409],
  ])("maps service errors to their HTTP status", async (error, status) => {
    list.mockRejectedValue(error);
    const response = await request(buildApp(list))
      .get("/trades/trade-1/evidence")
      .set("Authorization", "Bearer valid-token");
    expect(response.status).toBe(status);
    expect(response.body.error).toEqual(expect.any(String));
  });
});
