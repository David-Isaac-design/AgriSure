// Set required env vars before any module is loaded
process.env.NODE_ENV = process.env.NODE_ENV || "test";
// Use one deterministic test-only signing key in local and CI runs. Individual
// auth tests can override it to exercise custom signing configurations.
process.env.JWT_SECRET = "test-secret-at-least-32-characters-long";
process.env.JWT_ISSUER = process.env.JWT_ISSUER || "amana";
process.env.JWT_AUDIENCE = process.env.JWT_AUDIENCE || "amana-api";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://test:test@localhost:5432/test";
process.env.AMANA_ESCROW_CONTRACT_ID = process.env.AMANA_ESCROW_CONTRACT_ID || "CC4425PGNYVW6XNUM4SDI4YK2PGOE7Z72X5YKWDLM6HVLY4XMUD3TDVN";
process.env.USDC_CONTRACT_ID = process.env.USDC_CONTRACT_ID || "CBSNUY3FGAJ5ANHQSKVJ5NV4MOIJGP3SE5MM7SJZ6CFOXRASXPWMJMZB";
process.env.ADMIN_SECRET_KEY = process.env.ADMIN_SECRET_KEY || "test-admin-secret-key-value";
process.env.ADMIN_ROUTES_ENABLED = process.env.ADMIN_ROUTES_ENABLED || "true";

// Keep unit tests independent from local infrastructure. Queue-specific tests
// install their own BullMQ/ioredis mocks and still exercise queue wiring.
jest.mock("bullmq", () => ({
  Queue: class {
    add = jest.fn(async () => ({ id: "test-job" }));
    getJobs = jest.fn(async () => []);
    getJob = jest.fn(async () => null);
    getJobCounts = jest.fn(async () => ({}));
    upsertJobScheduler = jest.fn(async () => ({}));
    close = jest.fn(async () => undefined);
    on = jest.fn().mockReturnThis();
    constructor(public readonly name: string) {}
  },
  Worker: class {
    close = jest.fn(async () => undefined);
    on = jest.fn().mockReturnThis();
    constructor(_name: string, _processor: unknown) {}
  },
}));

jest.mock("ioredis", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    status: "ready",
    on: jest.fn().mockReturnThis(),
    quit: jest.fn(async () => "OK"),
    disconnect: jest.fn(),
    get: jest.fn(async () => null),
    set: jest.fn(async () => "OK"),
    del: jest.fn(async () => 0),
    exists: jest.fn(async () => 0),
    ping: jest.fn(async () => "PONG"),
    getdel: jest.fn(async () => null),
  })),
}));
