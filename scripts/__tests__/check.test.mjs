import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanMode, exitCode, parseArgs } from "../check.mjs";
import { gateEnv } from "../gate-env.mjs";

describe("check.mjs parseArgs", () => {
  it("runs every step in order by default", () => {
    expect(parseArgs([])).toEqual({ steps: ["lint", "typecheck", "test", "build", "smoke"], clean: false });
  });

  it("--no-build drops build and smoke; --clean is recorded", () => {
    expect(parseArgs(["--no-build", "--clean"])).toEqual({ steps: ["lint", "typecheck", "test"], clean: true });
  });

  it("--only keeps canonical order regardless of input order", () => {
    expect(parseArgs(["--only=test,lint"]).steps).toEqual(["lint", "test"]);
  });

  it("rejects unknown steps and flags", () => {
    expect(() => parseArgs(["--only=lint,deploy"])).toThrow(/--only/);
    expect(() => parseArgs(["--only="])).toThrow(/--only/);
    expect(() => parseArgs(["--fast"])).toThrow(/Unknown argument/);
  });

  it("rejects an --only list that --no-build cancels completely", () => {
    expect(() => parseArgs(["--only=build", "--no-build"])).toThrow(/nothing would run/);
    expect(() => parseArgs(["--no-build", "--only=build"])).toThrow(/nothing would run/);
    expect(() => parseArgs(["--only=smoke", "--no-build"])).toThrow(/nothing would run/);
    expect(() => parseArgs(["--only=build,smoke", "--no-build"])).toThrow(/nothing would run/);
  });

  it("never resolves to an empty step list", () => {
    for (const argv of [[], ["--no-build"], ["--only=build"], ["--only=lint", "--no-build"], ["--clean", "--no-build"]]) {
      expect(parseArgs(argv).steps.length).toBeGreaterThan(0);
    }
  });
});

describe("check.mjs exitCode", () => {
  it("fails loudly when no step ran", () => {
    expect(exitCode([])).not.toBe(0);
  });

  it("passes only when every executed step passed", () => {
    expect(exitCode([{ name: "lint", ok: true }])).toBe(0);
    expect(exitCode([{ name: "lint", ok: true }, { name: "test", ok: false }])).toBe(1);
  });
});

describe("check.mjs cleanMode", () => {
  it("is off without --clean", () => {
    expect(cleanMode(parseArgs([]))).toBe("off");
  });

  it("cleans when build runs", () => {
    expect(cleanMode(parseArgs(["--clean"]))).toBe("clean");
  });

  it("reports a no-op when build is not among the steps", () => {
    expect(cleanMode(parseArgs(["--clean", "--no-build"]))).toBe("noop");
    expect(cleanMode(parseArgs(["--clean", "--only=lint"]))).toBe("noop");
  });
});

describe("gateEnv", () => {
  it("blanks every variable declared in an env file and replaces the Clerk pair", () => {
    const root = mkdtempSync(join(tmpdir(), "gate-env-"));
    try {
      writeFileSync(join(root, ".env.local"), "# NOTE=x\nDATABASE_URL=real\nexport NEW_SECRET = real\nCLERK_SECRET_KEY=real\n");
      const env = gateEnv(root, { PATH: "keep", DATABASE_URL: "real", CLERK_SECRET_KEY: "real" });
      expect(env).toMatchObject({ PATH: "keep", DATABASE_URL: "", NEW_SECRET: "", BLOB_READ_WRITE_TOKEN: "" });
      expect(Object.values(env)).not.toContain("real");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
