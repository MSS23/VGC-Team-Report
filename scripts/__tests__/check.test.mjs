import { describe, expect, it } from "vitest";
import { parseArgs } from "../check.mjs";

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
});
