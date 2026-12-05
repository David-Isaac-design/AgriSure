import express from 'express';
import request from 'supertest';

const mockCreate = jest.fn();
const mockFindFirst = jest.fn();

jest.mock('../../lib/db', () => ({
  prisma: {
    contractPauseLog: {
      create: (...args: unknown[]) => mockCreate(...args),
      findFirst: (...args: unknown[]) => mockFindFirst(...args),
    },
  },
}));

jest.mock('../../middleware/auth.middleware', () => ({
  authMiddleware: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
jest.mock('../../middleware/admin.middleware', () => ({
  adminMiddleware: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import { createAdminPauseRouter } from '../admin.pause.routes';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(createAdminPauseRouter());
  return app;
}

describe('admin.pause.routes', () => {
  beforeEach(() => {
    mockCreate.mockReset();
    mockFindFirst.mockReset();
  });

  describe('POST /api/admin/contract/pause', () => {
    it('writes a ContractPauseLog and returns success on the happy path', async () => {
      const log = {
        id: 'log-1',
        guardianAddress: 'GABC123',
        paused: true,
        reason: 'maintenance',
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
      };
      mockCreate.mockResolvedValue(log);

      const res = await request(buildApp())
        .post('/api/admin/contract/pause')
        .send({ guardianAddress: 'GABC123', reason: 'maintenance' });

      expect(res.status).toBe(200);
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          guardianAddress: 'GABC123',
          paused: true,
        }),
      });
    });

    it('rejects a request missing guardianAddress without writing', async () => {
      const res = await request(buildApp())
        .post('/api/admin/contract/pause')
        .send({ reason: 'maintenance' });

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/admin/contract/unpause', () => {
    it('writes a ContractPauseLog and returns success on the happy path', async () => {
      const log = {
        id: 'log-2',
        guardianAddress: 'GABC123',
        paused: false,
        reason: 'resolved',
        createdAt: new Date('2024-01-02T00:00:00.000Z'),
      };
      mockCreate.mockResolvedValue(log);

      const res = await request(buildApp())
        .post('/api/admin/contract/unpause')
        .send({ guardianAddress: 'GABC123', reason: 'resolved' });

      expect(res.status).toBe(200);
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          guardianAddress: 'GABC123',
          paused: false,
        }),
      });
    });

    it('rejects a request missing guardianAddress without writing', async () => {
      const res = await request(buildApp())
        .post('/api/admin/contract/unpause')
        .send({ reason: 'resolved' });

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/admin/contract/pause-status', () => {
    it('returns the latest log entry ordered by createdAt desc', async () => {
      const latest = {
        id: 'log-3',
        guardianAddress: 'GABC123',
        paused: true,
        reason: 'maintenance',
        createdAt: new Date('2024-02-01T00:00:00.000Z'),
      };
      mockFindFirst.mockResolvedValue(latest);

      const res = await request(buildApp()).get('/api/admin/contract/pause-status');

      expect(res.status).toBe(200);
      expect(mockFindFirst).toHaveBeenCalledTimes(1);
      expect(mockFindFirst).toHaveBeenCalledWith({
        orderBy: { createdAt: 'desc' },
        select: { paused: true, guardianAddress: true, reason: true, createdAt: true },
      });
      expect(res.body).toEqual(
        expect.objectContaining({ lastEvent: expect.objectContaining({ id: 'log-3', paused: true }) }),
      );
    });
  });
});
