import { PrismaClient, TradeStatus } from "@prisma/client";
import {
  ReputationService,
  sanitizeReviewComment,
} from "../reputation.service";

function makeService() {
  const prisma = {
    trade: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn(),
    },
    dispute: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    reputation: {
      upsert: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    tradeReview: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    },
  };
  return {
    service: new ReputationService(prisma as unknown as PrismaClient),
    prisma,
  };
}

describe("ReputationService", () => {
  it("calculates each volume tier and clamps both ends of the score range", () => {
    expect(ReputationService.calculateTrustScore({
      completedTrades: 0,
      disputesLost: 0,
      disputesInitiated: 0,
      totalTrades: 0,
    })).toMatchObject({ score: 50, volumeBonus: 0 });
    expect(ReputationService.calculateTrustScore({
      completedTrades: 0,
      disputesLost: 0,
      disputesInitiated: 0,
      totalTrades: 10,
    }).volumeBonus).toBe(5);
    expect(ReputationService.calculateTrustScore({
      completedTrades: 0,
      disputesLost: 0,
      disputesInitiated: 0,
      totalTrades: 25,
    }).volumeBonus).toBe(8);
    expect(ReputationService.calculateTrustScore({
      completedTrades: 0,
      disputesLost: 0,
      disputesInitiated: 0,
      totalTrades: 50,
    }).volumeBonus).toBe(15);
    expect(ReputationService.calculateTrustScore({
      completedTrades: 50,
      disputesLost: 0,
      disputesInitiated: 0,
      totalTrades: 50,
    }).score).toBe(100);
    expect(ReputationService.calculateTrustScore({
      completedTrades: 0,
      disputesLost: 20,
      disputesInitiated: 0,
      totalTrades: 0,
    }).score).toBe(0);
  });

  it("redacts contact and wallet data, masks profanity, normalizes whitespace, and caps comments", () => {
    const stellarAddress = `G${"A".repeat(55)}`;
    const comment = sanitizeReviewComment(
      `  Email me at buyer@example.test or +234 801 234 5678; wallet 0x${"a".repeat(40)} ${stellarAddress}. Damn!  `,
    );
    expect(comment).toContain("[redacted]");
    expect(comment).not.toContain("buyer@example.test");
    expect(comment).not.toContain("0x");
    expect(comment).toContain("****");
    expect(comment).not.toMatch(/\s{2,}/);
    expect(sanitizeReviewComment("x".repeat(600))).toHaveLength(500);
    expect(sanitizeReviewComment("A clean comment.")).toBe("A clean comment.");
  });

  it("recomputes a normalized wallet score from both trade roles and disputes", async () => {
    const { service, prisma } = makeService();
    prisma.trade.findMany
      .mockResolvedValueOnce([
        { status: TradeStatus.COMPLETED },
        { status: TradeStatus.FUNDED },
      ])
      .mockResolvedValueOnce([{ status: TradeStatus.COMPLETED }]);
    prisma.dispute.findMany.mockResolvedValue([
      { status: "RESOLVED" },
      { status: "OPEN" },
    ]);

    await expect(service.recomputeTrustScore("G-USER")).resolves.toBe(48);
    expect(prisma.trade.findMany).toHaveBeenNthCalledWith(1, {
      where: { buyerAddress: "g-user" },
    });
    expect(prisma.trade.findMany).toHaveBeenNthCalledWith(2, {
      where: { sellerAddress: "g-user" },
    });
    expect(prisma.reputation.upsert).toHaveBeenCalledWith({
      where: { walletAddress: "g-user" },
      create: { walletAddress: "g-user", trustScore: 48 },
      update: { trustScore: 48 },
    });
    expect(service.getTrustScoreSpec().base).toBe(50);
  });

  it("updates every nightly score and reports only rows with score drift", async () => {
    const { service, prisma } = makeService();
    prisma.reputation.findMany.mockResolvedValue([
      { walletAddress: "G-UNCHANGED", trustScore: 50 },
      { walletAddress: "G-DRIFT", trustScore: 20 },
    ]);
    prisma.trade.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ status: TradeStatus.COMPLETED }])
      .mockResolvedValueOnce([]);
    prisma.dispute.findMany.mockResolvedValue([]);

    await expect(service.runNightlyRecompute()).resolves.toEqual({
      checked: 2,
      drifted: 1,
      entries: [{
        walletAddress: "G-DRIFT",
        storedScore: 20,
        computedScore: 55,
        drift: 35,
      }],
    });
    expect(prisma.reputation.update).toHaveBeenCalledTimes(2);
    await expect(service.recomputeAllTrustScores()).resolves.toMatchObject({
      checked: 2,
    });
  });

  it("returns an empty user's reputation with the default success rate", async () => {
    const { service } = makeService();

    await expect(service.getUserReputation("G-USER")).resolves.toEqual({
      trustScore: 50,
      totalTrades: 0,
      completedTrades: 0,
      disputedTrades: 0,
      successRate: 100,
      history: [],
    });
  });

  it("combines completed trades, disputes, and reviews into ordered reputation history", async () => {
    const { service, prisma } = makeService();
    prisma.trade.findMany
      .mockResolvedValueOnce([
        {
          tradeId: "completed-buyer-1",
          buyerAddress: "g-user",
          status: TradeStatus.COMPLETED,
          createdAt: new Date("2026-01-01T00:00:00Z"),
          completedAt: null,
        },
        {
          tradeId: "disputed-trade",
          buyerAddress: "g-user",
          status: TradeStatus.DISPUTED,
          createdAt: new Date("2026-01-02T00:00:00Z"),
          completedAt: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          tradeId: "completed-seller-2",
          buyerAddress: "g-other",
          status: TradeStatus.COMPLETED,
          createdAt: new Date("2026-01-03T00:00:00Z"),
          completedAt: new Date("2026-01-04T00:00:00Z"),
        },
      ]);
    prisma.dispute.findMany.mockResolvedValue([
      {
        id: "dispute-1",
        tradeId: "disputed-trade",
        status: "RESOLVED",
        createdAt: new Date("2026-01-05T00:00:00Z"),
      },
      {
        id: "dispute-2",
        tradeId: "another-trade",
        status: "OPEN",
        createdAt: new Date("2026-01-02T00:00:00Z"),
      },
    ]);
    prisma.tradeReview.findMany.mockResolvedValue([
      {
        id: "review-1",
        tradeId: "completed-seller-2",
        rating: 5,
        createdAt: new Date("2026-01-06T00:00:00Z"),
      },
      {
        id: "review-2",
        tradeId: "completed-buyer-1",
        rating: 1,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ]);

    const result = await service.getUserReputation("G-USER");
    expect(result).toMatchObject({
      totalTrades: 3,
      completedTrades: 2,
      disputedTrades: 1,
      successRate: 66.7,
      trustScore: 48,
    });
    expect(result.history.map((item) => item.type)).toEqual([
      "trade_review",
      "dispute_resolved",
      "trade_completed",
      "dispute_initiated",
      "trade_completed",
      "trade_review",
    ]);
    expect(result.history.find((item) => item.id === "trade-completed-buyer-1")?.timestamp)
      .toBe("2026-01-01T00:00:00.000Z");
  });

  it("validates ratings, trade existence, counterparty identity, completion, and duplicate reviews", async () => {
    const { service, prisma } = makeService();
    const review = { tradeId: "trade-1", reviewerAddress: "G-BUYER", rating: 5 };

    await expect(service.submitTradeReview({ ...review, rating: 2.5 }))
      .rejects.toThrow("Rating must be an integer between 1 and 5");
    await expect(service.submitTradeReview(review)).rejects.toThrow("Trade not found");

    prisma.trade.findUnique.mockResolvedValue({
      tradeId: "trade-1", buyerAddress: "g-buyer", sellerAddress: "g-seller",
      status: TradeStatus.FUNDED,
    });
    await expect(service.submitTradeReview({ ...review, reviewerAddress: "G-OTHER" }))
      .rejects.toThrow("Only trade counterparties may submit a review");
    await expect(service.submitTradeReview(review))
      .rejects.toThrow("Reviews are only allowed after completion or a resolved dispute");

    prisma.trade.findUnique.mockResolvedValue({
      tradeId: "trade-1", buyerAddress: "g-buyer", sellerAddress: "g-seller",
      status: TradeStatus.COMPLETED,
    });
    prisma.tradeReview.findUnique.mockResolvedValue({ id: "existing" });
    await expect(service.submitTradeReview(review))
      .rejects.toThrow("A review has already been submitted for this trade");
  });

  it("stores sanitized reviews for either counterparty and permits resolved disputes", async () => {
    const { service, prisma } = makeService();
    prisma.trade.findUnique.mockResolvedValue({
      tradeId: "trade-1", buyerAddress: "g-buyer", sellerAddress: "g-seller",
      status: TradeStatus.COMPLETED,
    });
    prisma.tradeReview.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "review-1", ...data, createdAt: new Date("2026-02-01T00:00:00Z"),
    }));

    await expect(service.submitTradeReview({
      tradeId: "trade-1",
      reviewerAddress: "G-BUYER",
      rating: 4,
      comment: "contact buyer@example.test",
    })).resolves.toEqual({
      id: "review-1",
      tradeId: "trade-1",
      reviewerAddress: "g-buyer",
      revieweeAddress: "g-seller",
      rating: 4,
      comment: "contact [redacted]",
      createdAt: "2026-02-01T00:00:00.000Z",
    });

    prisma.tradeReview.findUnique.mockResolvedValue(null);
    prisma.trade.findUnique.mockResolvedValue({
      tradeId: "trade-1", buyerAddress: "g-buyer", sellerAddress: "g-seller",
      status: TradeStatus.FUNDED,
    });
    prisma.dispute.findFirst.mockResolvedValue({ status: "CLOSED" });
    await expect(service.submitTradeReview({
      tradeId: "trade-1", reviewerAddress: "G-SELLER", rating: 3,
    })).resolves.toMatchObject({ revieweeAddress: "g-buyer" });
  });
});
