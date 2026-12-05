const base = require("./jest.config.js");

module.exports = {
  ...base,
  testMatch: ["<rootDir>/src/__tests__/performance.load.test.ts"],
  testPathIgnorePatterns: [],
  maxWorkers: 1,
  collectCoverage: false,
};
