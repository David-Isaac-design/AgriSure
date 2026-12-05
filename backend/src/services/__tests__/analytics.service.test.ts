import {
  AnalyticsService,
  AnalyticsEventName,
  buildDailyMetrics,
  toDailyMetricsCsv,
  type CooperativeStatsSource,
} from "../analytics.service";
import { appLogger } from "../../middleware/logger";

jest.mock("../../middleware/logger", () => ({
  appLogger: {
    info: jest.fn(),
    warn: jest.fn(),
  },
}));

const mockLogger = appLogger as unknown as { info: jest.Mock; warn: jest.Mock };

// Subclass that lets tests control the DB persistence path
class TestAnalyticsService extends AnalyticsService {
  persistResult: Promise<void> = Promise.resolve();
  persistCalled = false;

  protected async persistEvent(): Promise<void> {
    this.persistCalled = true;
    return this.persistResult;
  }
}

describe("AnalyticsService", () => {
  let service: TestAnalyticsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TestAnalyticsService();
  });

  const allEvents: AnalyticsEventName[] = [
    "trade.created",
    "trade.funded",
    "trade.confirmed",
    "trade.disputed",
    "trade.resolved",
    "trade.cancelled",
    "user.registered",
    "user.connected_wallet",
  ];

  it.each(allEvents)("emits %s via appLogger.info", async (event) => {
    service.track(event, "user-1");

    expect(mockLogger.info).toHaveBeenCalledTimes(1);
    const [logObj, msg] = mockLogger.info.mock.calls[0];
    expect(msg).toBe("analytics_event");
    expect(logObj.analytics.event).toBe(event);

    await Promise.resolve();
  });

  it("includes userId, tradeId, and metadata in log payload", () => {
    service.track("trade.created", "user-42", "trade-99", { amount: 100 });

    const [logObj] = mockLogger.info.mock.calls[0];
    expect(logObj.analytics).toMatchObject({
      event: "trade.created",
      userId: "user-42",
      tradeId: "trade-99",
      metadata: { amount: 100 },
    });
    expect(typeof logObj.analytics.timestamp).toBe("string");
  });

  it("omits tradeId and metadata when not provided", () => {
    service.track("user.registered", "user-1");

    const [logObj] = mockLogger.info.mock.calls[0];
    expect(logObj.analytics).not.toHaveProperty("tradeId");
    expect(logObj.analytics).not.toHaveProperty("metadata");
  });

  it("calls persistEvent", async () => {
    service.track("trade.funded", "user-1");
    await Promise.resolve();
    expect(service.persistCalled).toBe(true);
  });

  it("does not throw when persistEvent rejects (fire-and-forget)", async () => {
    service.persistResult = Promise.reject(new Error("db down"));

    expect(() => service.track("trade.disputed", "user-1")).not.toThrow();

    // flush multiple microtask ticks so the .catch handler runs
    await new Promise(process.nextTick);

    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ event: "trade.disputed" }),
      "analytics_event: db write failed",
    );
  });

  it("track returns void synchronously", () => {
    const result = service.track("trade.cancelled", "user-1");
    expect(result).toBeUndefined();
  });

  it("computes date-filtered cooperative totals and caches the result", async () => {
    const source: CooperativeStatsSource = {
      listTrades: jest.fn().mockResolvedValue([
        { id: "1", cooperativeId: "coop-1", amount: 10, status: "funded", createdAt: "2026-01-01T00:00:00Z" },
        { id: "2", cooperativeId: "coop-1", amount: 20, status: "disputed", createdAt: "2026-01-02T00:00:00Z", disputed: true },
        { id: "3", cooperativeId: "coop-1", amount: 100, status: "completed", createdAt: "2026-02-01T00:00:00Z" },
      ]),
      listMembers: jest.fn().mockResolvedValue([
        { userId: "member-1", cooperativeId: "coop-1", trustScore: 88 },
        { userId: "member-2", cooperativeId: "other", trustScore: 99 },
      ]),
    };
    const cache = { get: jest.fn().mockResolvedValue(null), set: jest.fn().mockResolvedValue("OK") };
    service.setCooperativeStatsSource(source);
    service.setStatsCache(cache);

    const result = await service.getCooperativeStats("coop-1", {
      start: "2026-01-01T00:00:00Z",
      end: new Date("2026-01-31T23:59:59Z"),
    });

    expect(result).toMatchObject({
      cooperativeId: "coop-1",
      range: { start: "2026-01-01T00:00:00.000Z", end: "2026-01-31T23:59:59.000Z" },
      volume: 30,
      activeTrades: 2,
      disputeRate: 0.5,
      memberTrustScores: [{ userId: "member-1", trustScore: 88 }],
    });
    expect(cache.get).toHaveBeenCalledWith(expect.stringContaining("cooperative:stats:coop-1:"));
    expect(cache.set).toHaveBeenCalledWith(
      expect.stringContaining("cooperative:stats:coop-1:"),
      JSON.stringify(result),
      "EX",
      300,
    );
  });

  it("uses a cached cooperative result and falls back when cache operations fail", async () => {
    const cached = { cooperativeId: "cached", volume: 4 };
    const cache = { get: jest.fn().mockResolvedValue(JSON.stringify(cached)), set: jest.fn() };
    service.setStatsCache(cache);
    await expect(service.getCooperativeStats("coop-1")).resolves.toEqual(cached);
    expect(cache.set).not.toHaveBeenCalled();

    cache.get.mockRejectedValueOnce(new Error("redis unavailable"));
    cache.set.mockRejectedValueOnce(new Error("redis unavailable"));
    service.setCooperativeStatsSource({
      listTrades: async () => [],
      listMembers: async () => [],
    });
    const fallback = await service.getCooperativeStats("coop-1", { start: "invalid", end: "also-invalid" });
    expect(fallback).toMatchObject({ cooperativeId: "coop-1", range: { start: null, end: null }, volume: 0 });
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ cacheKey: expect.any(String) }),
      "cooperative_stats: cache read failed",
    );
    expect(mockLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ cacheKey: expect.any(String) }),
      "cooperative_stats: cache write failed",
    );
  });

  it("builds ordered daily metrics and CSV for valid and invalid timestamps", async () => {
    const trades = [
      { id: "later", cooperativeId: "coop-1", amount: 12, status: "completed", createdAt: "2026-01-02T00:00:00Z", completedAt: "2026-01-02T12:00:00Z" },
      { id: "earlier", cooperativeId: "coop-1", amount: 8, status: "disputed", createdAt: new Date("2026-01-01T00:00:00Z"), completedAt: "2026-01-01T01:00:00Z" },
      { id: "negative", cooperativeId: "coop-1", amount: 2, status: "created", createdAt: "2026-01-01T02:00:00Z", completedAt: "2026-01-01T01:00:00Z" },
      { id: "invalid", cooperativeId: "coop-1", amount: 100, status: "created", createdAt: "bad-date" },
    ];
    service.setCooperativeStatsSource({
      listTrades: async () => trades,
      listMembers: async () => [],
    });

    const rows = await service.getCooperativeDailyMetrics("coop-1");
    expect(rows).toEqual([
      { date: "2026-01-01", trades: 2, gmv: 10, disputedTrades: 1, disputeRate: 0.5, settledTrades: 1, avgTimeToSettleHours: 1 },
      { date: "2026-01-02", trades: 1, gmv: 12, disputedTrades: 0, disputeRate: 0, settledTrades: 1, avgTimeToSettleHours: 12 },
    ]);
    expect(buildDailyMetrics([], { start: "invalid", end: "invalid" })).toEqual([]);
    expect(toDailyMetricsCsv(rows)).toContain("2026-01-01,2,10,1,0.5,1,1");
    expect(toDailyMetricsCsv([{ ...rows[0], avgTimeToSettleHours: null }])).toContain("2026-01-01,2,10,1,0.5,1,");
  });
});
