import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "../check.mjs";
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
