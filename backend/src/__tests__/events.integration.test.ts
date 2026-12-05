import { PrismaClient, TradeStatus } from "@prisma/client";

const mockScValToNative = jest.fn((value: { value?: unknown }) => value.value);

jest.mock("../services/webhook.service", () => ({
  webhookService: { dispatch: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock("@stellar/stellar-sdk", () => ({
  rpc: { Server: jest.fn() },
  scValToNative: (value: { value?: unknown }) => mockScValToNative(value),
}));

jest.mock("../config/eventListener.config", () => ({
  getEventListenerConfig: () => ({
    rpcUrl: "https://rpc.example.test",
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    pollIntervalMs: 1_000,
    backoffInitialMs: 100,
    backoffMaxMs: 5_000,
    processedLedgersCacheSize: 100,
    outboxMaxAttempts: 5,
  }),
}));

import { EventListenerService } from "../services/eventListener.service";

function rawEvent(
  ledger: number,
  eventType: string,
  tradeId: string,
  data: Record<string, unknown> = {},
  eventId = `event-${ledger}`,
) {
  return {
    ledger,
    topic: [{ value: eventType }, { value: tradeId }],
    value: {
      type: "map",
      value: Object.entries(data).map(([key, value]) => ({
        key: { type: "symbol", value: key },
        val: { type: "string", value: String(value) },
      })),
    },
    contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
    id: eventId,
    type: "contract",
  } as any;
}

function makeDatabase() {
  let trade: Record<string, any> | null = null;
  let dispute: Record<string, any> | null = null;
  const tradeCreate = jest.fn(async ({ data }: { data: Record<string, any> }) => {
    trade = { ...data };
    return trade;
  });
  const tradeUpdateMany = jest.fn(async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
    if (!trade || trade.status !== where.status || trade.version !== where.version) return { count: 0 };
    trade = {
      ...trade,
      ...data,
      version: typeof data.version === "object" ? trade.version + data.version.increment : data.version,
    };
    return { count: 1 };
  });
  const transaction = {
    trade: {
      findUnique: jest.fn(async () => trade),
      create: tradeCreate,
      updateMany: tradeUpdateMany,
    },
    dispute: {
      findUnique: jest.fn(async () => dispute),
      create: jest.fn(async ({ data }: { data: Record<string, any> }) => {
        dispute = { ...data };
        return dispute;
      }),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    processedEvent: {
      findUnique: jest.fn(async () => null),
      create: jest.fn(async () => ({})),
    },
  };
  const prisma = {
    ...transaction,
    $transaction: jest.fn(async (callback: (tx: typeof transaction) => Promise<void>) => callback(transaction)),
  } as unknown as PrismaClient;
  return { prisma, transaction, tradeCreate, tradeUpdateMany, getTrade: () => trade, getDispute: () => dispute };
}

describe("Soroban event listener integration", () => {
  let eventListener: EventListenerService;

  beforeEach(() => {
    mockScValToNative.mockClear();
  });

  afterEach(() => {
    eventListener?.stop();
    jest.restoreAllMocks();
  });

  it("decodes and persists a TradeCreated event from the Soroban RPC shape", async () => {
    const db = makeDatabase();
    eventListener = new EventListenerService(db.prisma);

    await eventListener.processEvent(rawEvent(100, "TradeCreated", "trade-1", {
      buyer: "GBUYER",
      seller: "GSELLER",
      amount_usdc: "1250000000",
    }));

    expect(db.tradeCreate).toHaveBeenCalledWith({
      data: {
        tradeId: "trade-1",
        buyerAddress: "GBUYER",
        sellerAddress: "GSELLER",
        amountUsdc: "1250000000",
        status: TradeStatus.CREATED,
        version: 1,
      },
    });
  });

  it("applies valid lifecycle transitions and materializes an on-chain dispute", async () => {
    const db = makeDatabase();
    eventListener = new EventListenerService(db.prisma);

    await eventListener.processEvent(rawEvent(100, "TradeCreated", "trade-1", {
      buyer: "GBUYER",
      seller: "GSELLER",
      amount_usdc: "1250000000",
    }));
    await eventListener.processEvent(rawEvent(101, "TradeFunded", "trade-1", { amount_usdc: "1250000000" }));
    await eventListener.processEvent(rawEvent(102, "DeliveryConfirmed", "trade-1", { buyer: "GBUYER" }));
    await eventListener.processEvent(rawEvent(103, "DisputeInitiated", "trade-1", {
      initiator: "GBUYER",
      reason: "Goods arrived damaged",
    }));

    expect(db.getTrade()?.status).toBe(TradeStatus.DISPUTED);
    expect(db.getTrade()?.version).toBe(4);
    expect(db.getDispute()).toEqual(expect.objectContaining({
      tradeId: "trade-1",
      initiator: "gbuyer",
      reason: "Goods arrived damaged",
      status: "OPEN",
    }));
  });

  it("ignores an out-of-order transition without changing the trade", async () => {
    const db = makeDatabase();
    eventListener = new EventListenerService(db.prisma);
    await eventListener.processEvent(rawEvent(100, "TradeCreated", "trade-1", {
      buyer: "GBUYER",
      seller: "GSELLER",
      amount_usdc: "1250000000",
    }));

    await eventListener.processEvent(rawEvent(102, "DeliveryConfirmed", "trade-1"));

    expect(db.getTrade()?.status).toBe(TradeStatus.CREATED);
    expect(db.tradeUpdateMany).not.toHaveBeenCalled();
  });

  it("deduplicates the same event ID before dispatch", async () => {
    const db = makeDatabase();
    eventListener = new EventListenerService(db.prisma);
    const created = rawEvent(100, "TradeCreated", "trade-1", {
      buyer: "GBUYER",
      seller: "GSELLER",
      amount_usdc: "1250000000",
    }, "same-event");

    await eventListener.processEvent(created);
    await eventListener.processEvent(created);

    expect(db.tradeCreate).toHaveBeenCalledTimes(1);
  });

  it("skips an unknown event topic without touching persistence", async () => {
    const db = makeDatabase();
    eventListener = new EventListenerService(db.prisma);

    await eventListener.processEvent(rawEvent(100, "UnrecognizedTopic", "trade-1"));

    expect(db.tradeCreate).not.toHaveBeenCalled();
    expect(db.tradeUpdateMany).not.toHaveBeenCalled();
  });
});
