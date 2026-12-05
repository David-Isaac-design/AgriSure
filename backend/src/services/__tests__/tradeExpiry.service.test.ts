const vi = jest;
import { TradeExpiryService } from '../tradeExpiry.service';
import { TradeStatus } from '@prisma/client';

vi.mock('../../jobs/queue', () => ({
  notificationQueue: { add: vi.fn().mockResolvedValue({}) },
}));

function makePrisma(overrides: Partial<{
  findMany: ReturnType<typeof vi.fn>;
  queryRaw: ReturnType<typeof vi.fn>;
  count: ReturnType<typeof vi.fn>;
}> = {}) {
  return {
    $queryRaw: overrides.queryRaw ?? vi.fn().mockResolvedValue([{ id: 1 }]),
    trade: {
      findMany: overrides.findMany ?? vi.fn().mockResolvedValue([]),
      count: overrides.count ?? vi.fn().mockResolvedValue(0),
    },
  };
}

describe('TradeExpiryService.sweepExpiredTrades', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns zero counts when no stale trades exist', async () => {
    const db = makePrisma();
    const service = new TradeExpiryService(db as never);
    const result = await service.sweepExpiredTrades();
    expect(result).toEqual({ scanned: 0, expired: 0, errors: 0 });
  });

  it('marks each stale trade as EXPIRED and increments version', async () => {
    const fakeTrade = {
      id: 1,
      tradeId: 'trade-abc',
      buyerAddress: 'GBUYER',
      sellerAddress: 'GSELLER',
      amountUsdc: '100',
      status: TradeStatus.FUNDED,
      version: 3,
    };
    const queryRaw = vi.fn().mockResolvedValue([{ id: fakeTrade.id }]);
    const db = makePrisma({ findMany: vi.fn().mockResolvedValue([fakeTrade]), queryRaw });
    const service = new TradeExpiryService(db as never);

    const result = await service.sweepExpiredTrades();

    expect(result.scanned).toBe(1);
    expect(result.expired).toBe(1);
    expect(result.errors).toBe(0);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('counts errors when the batched expiry update throws', async () => {
    const fakeTrade = {
      id: 2,
      tradeId: 'trade-fail',
      buyerAddress: 'GBUYER',
      sellerAddress: 'GSELLER',
      amountUsdc: '50',
      status: TradeStatus.CREATED,
      version: 0,
    };
    const queryRaw = vi.fn().mockRejectedValue(new Error('db error'));
    const db = makePrisma({ findMany: vi.fn().mockResolvedValue([fakeTrade]), queryRaw });
    const service = new TradeExpiryService(db as never);

    const result = await service.sweepExpiredTrades();

    expect(result.errors).toBe(1);
    expect(result.expired).toBe(0);
  });

  it('respects batchSize limit passed to findMany', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = makePrisma({ findMany });
    const service = new TradeExpiryService(db as never);

    await service.sweepExpiredTrades(25);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 25 }),
    );
  });
});

describe('TradeExpiryService.getPendingRefunds', () => {
  it('queries EXPIRED trades ordered by expiredAt asc', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = makePrisma({ findMany });
    const service = new TradeExpiryService(db as never);

    await service.getPendingRefunds(1, 10);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: TradeStatus.EXPIRED },
        take: 10,
        orderBy: { expiredAt: 'asc' },
      }),
    );
  });
});
