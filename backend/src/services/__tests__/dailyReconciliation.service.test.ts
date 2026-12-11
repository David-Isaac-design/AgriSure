jest.mock("../../lib/cache", () => ({
  cacheGet: jest.fn(),
  cacheSet: jest.fn(),
}));
jest.mock("../alert.service", () => ({
  alertService: { dispatch: jest.fn() },
}));
jest.mock("../stellar.service", () => ({
  StellarService: jest.fn(() => ({ getAccountBalance: jest.fn() })),
}));
jest.mock("../../middleware/logger", () => ({
  appLogger: { info: jest.fn(), error: jest.fn() },
}));
jest.mock("../../config/env", () => ({
  env: {
    RECONCILIATION_WARNING_THRESHOLD_BPS: 100,
    RECONCILIATION_CRITICAL_THRESHOLD_BPS: 1000,
  },
}));

import { cacheGet, cacheSet } from "../../lib/cache";
import { alertService } from "../alert.service";
import { DailyReconciliationService } from "../dailyReconciliation.service";
import type { StellarService } from "../stellar.service";

const mockedCacheGet = jest.mocked(cacheGet);
const mockedCacheSet = jest.mocked(cacheSet);
const mockedDispatch = jest.mocked(alertService.dispatch);

function makeService() {
  const prisma = {
    trade: { findMany: jest.fn().mockResolvedValue([]) },
    stream: { findMany: jest.fn().mockResolvedValue([]) },
    user: {},
  };
  const stellar = { getAccountBalance: jest.fn().mockResolvedValue("0") };
  return {
    service: new DailyReconciliationService(
      prisma as never,
      stellar as unknown as StellarService,
    ),
    prisma,
    stellar,
  };
}

describe("DailyReconciliationService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("caches an empty sweep summary without raising an alert", async () => {
    const { service, prisma } = makeService();

    const result = await service.sweep();

    expect(result).toMatchObject({
      accountsChecked: 0,
      driftsDetected: 0,
      warnings: 0,
      criticals: 0,
      reports: [],
    });
    expect(prisma.trade.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.stream.findMany).toHaveBeenCalledTimes(1);
    expect(mockedCacheSet).toHaveBeenCalledWith(
      "reconciliation:drift:summary",
      expect.objectContaining({ accountsChecked: 0 }),
      300,
    );
    expect(mockedDispatch).not.toHaveBeenCalled();
  });

  it("deduplicates addresses and dispatches the critical alert when critical drift exists", async () => {
    const { service, prisma, stellar } = makeService();
    prisma.trade.findMany.mockImplementation(async (args: { where?: { OR?: Array<Record<string, string>> } }) => {
      if (!args.where?.OR) {
        return [{ buyerAddress: "G-BUYER", sellerAddress: "G-SELLER" }] as never;
      }
      const address = args.where.OR[0]["buyerAddress"] ?? args.where.OR[1]["sellerAddress"];
      if (address === "G-STREAM") return [] as never;
      return [{ buyerAddress: address, amountUsdc: "10000" }] as never;
    });
    prisma.stream.findMany.mockResolvedValue([{ recipient: "G-STREAM" }] as never);
    stellar.getAccountBalance.mockImplementation(async (address: string) => {
      if (address === "G-BUYER") return "10101";
      if (address === "G-SELLER") return "12000";
      return "0";
    });

    const result = await service.sweep();

    expect(result.accountsChecked).toBe(3);
    expect(result.driftsDetected).toBe(2);
    expect(result.warnings).toBe(1);
    expect(result.criticals).toBe(1);
    expect(result.reports.map(({ severity }) => severity)).toEqual([
      "warning",
      "critical",
    ]);
    expect(mockedDispatch).toHaveBeenCalledWith(
      "reconciliation_drift_critical",
      expect.stringContaining("Critical drift"),
      expect.objectContaining({ criticals: 1, warnings: 1 }),
    );
  });

  it("continues after an account lookup fails and raises a failure alert for sweep errors", async () => {
    const partial = makeService();
    partial.prisma.trade.findMany.mockResolvedValue([
      { buyerAddress: "G-FAIL", sellerAddress: "G-OK" },
    ] as never);
    partial.stellar.getAccountBalance.mockImplementation(async (address: string) => {
      if (address === "G-FAIL") throw new Error("Horizon unavailable");
      return "0";
    });

    const result = await partial.service.sweep();
    expect(result.accountsChecked).toBe(2);
    expect(result.reports).toEqual([]);

    const failed = makeService();
    failed.prisma.trade.findMany.mockRejectedValue(new Error("database unavailable"));
    await expect(failed.service.sweep()).rejects.toThrow("database unavailable");
    expect(mockedDispatch).toHaveBeenCalledWith(
      "reconciliation_job_failure",
      expect.stringContaining("failed"),
      { error: "database unavailable" },
    );
  });

  it("reads the last drift summary from cache", async () => {
    mockedCacheGet.mockResolvedValueOnce({ sweepId: "sweep-1" } as never);
    const { service } = makeService();
    await expect(service.getDriftSummary()).resolves.toEqual({ sweepId: "sweep-1" });
    expect(mockedCacheGet).toHaveBeenCalledWith("reconciliation:drift:summary");
  });
});
