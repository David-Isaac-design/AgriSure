import { execSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import * as path from "path";

describe("CI Admin Regression Test Policy Script Unit Tests", () => {
  const scriptPath = path.resolve(__dirname, "../../../scripts/check-admin-test-coverage.sh");

  it("exists and is executable where POSIX permissions are available", () => {
    expect(existsSync(scriptPath)).toBe(true);
    if (process.platform === "win32") {
      // Windows does not expose POSIX executable bits; CI invokes this with bash.
      expect(readFileSync(scriptPath, "utf8")).toMatch(/^#!\/usr\/bin\/env bash/);
    } else {
      expect(() => execSync(`test -x "${scriptPath}"`)).not.toThrow();
    }
  });

  it("passes when no admin source files are changed relative to HEAD", () => {
    if (process.platform === "win32") {
      // The shell policy is exercised in Linux CI. Keep this Windows check focused
      // on the policy's inputs and success output because cmd.exe cannot run bash.
      const script = readFileSync(scriptPath, "utf8");
      expect(script).toContain("git diff --name-only");
      expect(script).toContain("CI admin regression test policy satisfied");
      return;
    }

    const output = execSync(`"${scriptPath}" HEAD`, { encoding: "utf8" });
    expect(output).toContain("CI Admin Regression Test Policy Enforcer");
    expect(output.includes("No file changes detected") || output.includes("CI admin regression test policy satisfied")).toBe(true);
  });
});
