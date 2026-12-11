/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  testTimeout: 15_000,
  roots: ["<rootDir>/src", "<rootDir>/prisma"],
  testMatch: ["**/__tests__/**/*.test.ts", "**/?(*.)+(spec|test).ts"],
  // The latency microbenchmark is run by its own CI step so it cannot measure
  // contention from unrelated Jest workers.
  testPathIgnorePatterns: ["<rootDir>/src/__tests__/performance\\.load\\.test\\.ts$"],
  moduleFileExtensions: ["ts", "js", "json"],
  transform: {
    // The production build type-checks the application. Jest transpiles test
    // fixtures so stale fixture-only type annotations don't block execution.
    "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.json", diagnostics: false }],
  },
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  modulePaths: ["<rootDir>"],
  setupFilesAfterEnv: ["<rootDir>/src/__tests__/setup.ts"],
  collectCoverage: true,
  coverageDirectory: "<rootDir>/coverage",
  coverageReporters: ["text", "lcov", "clover"],
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/**/*.d.ts",
    "!src/index.ts",
    "!src/**/*.types.ts",
    "!src/__tests__/performance.load.test.ts",
  ],
  coverageThreshold: {
    global: {
      branches: 60,
      functions: 65,
      lines: 70,
      statements: 70,
    },
  },
  forceExit: true,
  detectOpenHandles: true,
  maxWorkers: 2,
};
