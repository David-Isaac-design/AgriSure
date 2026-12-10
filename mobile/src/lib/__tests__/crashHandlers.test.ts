import { installCrashHandlers, stopAnrWatchdog } from '../crashHandlers';

describe('crash handlers', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalE2eFlag = process.env.EXPO_PUBLIC_E2E;

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    stopAnrWatchdog();
    jest.clearAllTimers();
    jest.useRealTimers();
    process.env.NODE_ENV = originalNodeEnv;
    if (originalE2eFlag === undefined) delete process.env.EXPO_PUBLIC_E2E;
    else process.env.EXPO_PUBLIC_E2E = originalE2eFlag;
  });

  it('does not start the repeating ANR timer in the E2E build', () => {
    process.env.NODE_ENV = 'development';
    process.env.EXPO_PUBLIC_E2E = 'true';

    installCrashHandlers();

    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps the ANR timer enabled in non-E2E production builds', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.EXPO_PUBLIC_E2E;

    installCrashHandlers();

    expect(jest.getTimerCount()).toBe(1);
  });
});
