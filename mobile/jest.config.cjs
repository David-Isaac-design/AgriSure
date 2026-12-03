module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.cjs'],
  // Keep test workers aligned with the two-core CI runners to avoid CPU and
  // memory contention making async UI tests hit their Jest timeouts.
  maxWorkers: 2,
};
