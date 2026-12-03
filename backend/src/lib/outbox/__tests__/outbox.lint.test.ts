import fs from "fs";
import os from "os";
import path from "path";
import { OutboxLintGuard } from "../outbox.lint";

describe("OutboxLintGuard", () => {
  let root: string;
  let services: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "outbox-lint-"));
    services = path.join(root, "services");
    fs.mkdirSync(services);
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("flags mutating methods without a mapped event and reports warnings", async () => {
    fs.writeFileSync(
      path.join(services, "trade.service.ts"),
      [
        "class TradeService {",
        "  @RequiresEvent(ServiceAction.CREATE_PENDING_TRADE)",
        "  async createTrade() {}",
        "  async deleteTrade() {}",
        '  @RequiresEvent("trade:unknown")',
        "  async releaseTrade() {}",
        "}",
      ].join("\n"),
    );

    const guard = new OutboxLintGuard();
    const violations = await guard.lintServices(services);
    const mappingWarnings = guard.verifyMappingsCoverage(services);

    expect(violations.map(({ method }) => method)).toEqual([
      "deleteTrade",
      "releaseTrade",
    ]);
    expect(guard.hasErrors()).toBe(true);
    expect(mappingWarnings.length).toBeGreaterThan(0);
    expect(guard.reportViolations()).toContain("outbox lint violations");
  });

  it("ignores non-service files and returns a clean report when no mutations exist", async () => {
    fs.writeFileSync(path.join(services, "README.md"), "not source");
    fs.writeFileSync(path.join(services, "read.service.ts"), "class ReadService {}\n");

    const guard = new OutboxLintGuard();
    expect(await guard.lintServices(services)).toEqual([]);
    expect(guard.hasErrors()).toBe(false);
    expect(guard.reportViolations()).toContain("All services");
    expect(guard.verifyMappingsCoverage(path.join(root, "missing"))).toEqual([]);
    await expect(guard.lintServices(path.join(root, "missing"))).rejects.toThrow(
      "Services directory not found",
    );
  });
});
