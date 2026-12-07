import { describe, expect, it } from "vitest";
import { cleanMode, exitCode, parseArgs } from "../check.mjs";

describe("check.mjs parseArgs", () => {
  it("runs every step in order by default", () => {
    expect(parseArgs([])).toEqual({ steps: ["lint", "typecheck", "test", "build"], clean: false });
  });

  it("--no-build drops build; --clean is recorded", () => {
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
