import express from "express";
import request from "supertest";
import { Keypair } from "@stellar/stellar-sdk";
import { TradeTemplateNotFoundError } from "../../services/trade.template.service";
import { createTradeTemplateRouter } from "../trade.template.routes";

const mockSave = jest.fn();
const mockList = jest.fn();
const mockCreateTradeFromTemplate = jest.fn();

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

jest.mock("../../services/trade.template.service", () => {
  class MockTradeTemplateNotFoundError extends Error {}
  return {
    TradeTemplateNotFoundError: MockTradeTemplateNotFoundError,
    TradeTemplateService: jest.fn().mockImplementation(() => ({
      save: (...args: unknown[]) => mockSave(...args),
      list: (...args: unknown[]) => mockList(...args),
      createTradeFromTemplate: (...args: unknown[]) => mockCreateTradeFromTemplate(...args),
    })),
  };
});

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", createTradeTemplateRouter({} as never));
  return app;
}

const validTemplate = () => ({
  name: "Harvest contract",
  sellerAddress: Keypair.random().publicKey(),
  amountUsdc: "100.00",
  buyerLossBps: 5000,
  sellerLossBps: 5000,
});

describe("trade.template.routes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("requires authentication before saving a template", async () => {
    const response = await request(buildApp()).post("/api/templates").send(validTemplate());
    expect(response.status).toBe(401);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it("validates and saves a template", async () => {
    const template = { id: 1, ...validTemplate() };
    mockSave.mockResolvedValue(template);
    const response = await request(buildApp())
      .post("/api/templates")
      .set("Authorization", "Bearer valid-token")
      .send(validTemplate());

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ template });
    expect(mockSave).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid template input", async () => {
    const response = await request(buildApp())
      .post("/api/templates")
      .set("Authorization", "Bearer valid-token")
      .send({});
    expect(response.status).toBe(400);
    expect(mockSave).not.toHaveBeenCalled();
  });

  it("lists only the authenticated user's templates", async () => {
    const templates = [{ id: 1, name: "Harvest contract" }];
    mockList.mockResolvedValue(templates);
    const response = await request(buildApp())
      .get("/api/templates")
      .set("Authorization", "Bearer valid-token");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ templates });
    expect(mockList).toHaveBeenCalledWith("GTESTBUYER", { page: 1, limit: 20 });
  });

  it("creates a trade from an owned template", async () => {
    const result = { tradeId: "trade-1", unsignedXdr: "unsigned-xdr", templateId: 1 };
    mockCreateTradeFromTemplate.mockResolvedValue(result);
    const response = await request(buildApp())
      .post("/api/from-template/1")
      .set("Authorization", "Bearer valid-token");

    expect(response.status).toBe(201);
    expect(response.body).toEqual(result);
    expect(mockCreateTradeFromTemplate).toHaveBeenCalledWith(1, "GTESTBUYER");
  });

  it("maps an absent template to 404", async () => {
    mockCreateTradeFromTemplate.mockRejectedValue(new TradeTemplateNotFoundError());
    const response = await request(buildApp())
      .post("/api/from-template/999")
      .set("Authorization", "Bearer valid-token");
    expect(response.status).toBe(404);
  });
});
