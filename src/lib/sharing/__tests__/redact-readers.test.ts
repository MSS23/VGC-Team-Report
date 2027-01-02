import { describe, it, expect, vi, beforeEach } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

/**
 * VGC-358 / VGC-345 — one redaction control, one call site, one fidelity rule.
 *
 * Tiered publishing (VGC-142) lets a creator hide items / EVs / IVs / nature
 * before an event. Every reader of share data has to honour that, and for a
 * while each reader re-implemented it from the `normalizePrivateFields` +
 * `redactPasteFields` pair — which is exactly how the fork route shipped with
 * no redaction at all and leaked hidden spreads to anyone who pressed Fork.
 *
 * This file is the guard the follow-up ticket asked for. It pins two things:
 *
 *  1. every share-data reader goes through the single helper
 *     `applyPrivateFieldRedaction`, so a fourth reader cannot quietly diverge;
 *  2. the fork route hands full fidelity to exactly the people who already see
 *     the unredacted report — the owner and accepted collaborators (VGC-345) —
 *     and nobody else.
 */

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), currentUser: vi.fn(async () => null) }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/security/input-validation", () => ({ getClientIp: vi.fn(() => "127.0.0.1") }));
vi.mock("@/lib/cache", () => ({ cacheInvalidatePrefix: vi.fn() }));
vi.mock("@/lib/posthog-server", () => ({ captureServerEvent: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { POST } from "@/app/api/share/[id]/fork/route";
import { applyPrivateFieldRedaction } from "@/lib/sharing/redact-paste";
import { buildShareHeroProps } from "@/app/s/[id]/hero";

// ---------------------------------------------------------------------------
// 1. Structural guard: one call site for the redaction control
// ---------------------------------------------------------------------------

/** The lower-level pair is private to the helper — only it may call them. */
const LOW_LEVEL_OWNER = path.join("src", "lib", "sharing", "redact-paste.ts");

/** Every reader of share data that must honour `privateFields`. */
const SHARE_DATA_READERS = [
  path.join("src", "app", "api", "share", "[id]", "route.ts"),
  path.join("src", "app", "api", "share", "[id]", "fork", "route.ts"),
  path.join("src", "app", "s", "[id]", "hero.tsx"),
  path.join("src", "app", "s", "[id]", "page.tsx"),
  path.join("src", "lib", "sharing", "link-preview-image.tsx"),
  path.join("src", "lib", "sharing", "team-graphic-image.tsx"),
  path.join("src", "lib", "spreads", "species-spreads.ts"),
];

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "__tests__" || entry === "node_modules") continue;
      sourceFiles(full, acc);
      continue;
    }
    if (/\.tsx?$/.test(entry)) acc.push(full);
  }
  return acc;
}

describe("share-data readers converge on applyPrivateFieldRedaction (VGC-358)", () => {
  it("has no production code calling the low-level redaction pair directly", () => {
    const root = path.resolve(process.cwd(), "src");
    const offenders = sourceFiles(root)
      .map((file) => path.relative(process.cwd(), file))
      .filter((file) => file !== LOW_LEVEL_OWNER)
      .filter((file) => {
        const src = readFileSync(path.resolve(process.cwd(), file), "utf8");
        return /\b(normalizePrivateFields|redactPasteFields)\s*\(/.test(src);
      });

    // A new reader that reaches for the pair instead of the one helper fails
    // here — that is the whole point of this assertion.
    expect(offenders).toEqual([]);
  });

  it("routes every known share-data reader through the one helper", () => {
    for (const reader of SHARE_DATA_READERS) {
      const src = readFileSync(path.resolve(process.cwd(), reader), "utf8");
      // `publicPaste` is that helper plus the paste limit, and `publicSpecies` reads from it.
      expect(src, `${reader} must redact via applyPrivateFieldRedaction, publicPaste or publicSpecies`).toMatch(
        /\b(applyPrivateFieldRedaction|publicPaste|publicSpecies)\(/,
      );
    }
  });

  // Regression (critic pass 4, review 1): the public lists read the raw paste, and a cut in it showed a hidden item.
  it("has no list or page that reads species out of a stored paste without the helper", () => {
    const raw = sourceFiles(path.resolve(process.cwd(), "src"))
      .map((file) => path.relative(process.cwd(), file).split(path.sep).join("/"))
      .filter((file) => /\bextractSpecies\(/.test(readFileSync(path.resolve(process.cwd(), file), "utf8")));

    expect(raw.sort()).toEqual([
      "src/app/api/champions/meta/route.ts", // a comment; it lists known species only
      "src/app/api/user/drafts/route.ts", // the author's own drafts
      "src/hooks/useHomePage.ts", // the paste in the editor
      "src/hooks/useShareUrl.ts", // the same paste, before its autosave
      "src/lib/sharing/redact-paste.ts", // publicSpecies
      "src/lib/spreads/species-spreads.ts", // redacted, or counts known species only
      "src/lib/utils/extract-species.ts",
    ]);
  });

  it("gives the /s/[id] hero the same redacted paste as the helper", () => {
    const data = {
      paste: "Miraidon @ Choice Specs\nEVs: 252 SpA\nTimid Nature\n",
      privateFields: ["item", "evs", "nature"],
    };
    const props = buildShareHeroProps({
      shareId: "abcd1234",
      row: { is_public: true, data },
      collaborators: [],
      heading: "Team",
    });
    const redacted = applyPrivateFieldRedaction(data).data.paste as string;

    expect(props).not.toBeNull();
    expect(props?.species).toEqual(["Miraidon"]);
    expect(redacted).not.toContain("Choice Specs");
    // The hero only publishes species, so the item must be gone from both.
    expect(JSON.stringify(props)).not.toContain("Choice Specs");
  });

  it("fails closed when the paste is not a string (malformed JSONB row)", () => {
    const { data, redactedFields } = applyPrivateFieldRedaction({
      paste: 42,
      privateFields: ["item"],
    });
    expect(data.paste).toBe("");
    expect(redactedFields).toEqual(["item"]);
  });
});

// ---------------------------------------------------------------------------
// 2. Fork fidelity: who is entitled to an unredacted copy (VGC-345)
// ---------------------------------------------------------------------------

const SOURCE_ID = "src12345";
const SOURCE_OWNER = "user-creator";
const COLLABORATOR = "user-collaborator";
const PENDING_COLLABORATOR = "user-pending";
const STRANGER = "user-stranger";

const SECRET_PASTE = `Miraidon @ Choice Specs
Ability: Hadron Engine
EVs: 252 SpA / 4 SpD / 252 Spe
Timid Nature
IVs: 0 Atk
- Electro Drift`;

const SOURCE_DATA: Record<string, unknown> = {
  paste: SECRET_PASTE,
  creatorName: "SourceCreator",
  privateFields: ["item", "evs", "ivs", "nature"],
};

type CollaboratorRow = { user_id: string; status: string | null };

/**
 * Tagged-template `sql` stand-in. Models the `collaborators` table in memory,
 * including the `COALESCE(status, 'accepted') = 'accepted'` filter the real
 * query pushes into Postgres, and captures the fork INSERT's `data` payload.
 */
function makeSql(captured: { dataJson: string | null }, collaborators: CollaboratorRow[]) {
  return (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join(" ? ");
    if (/SELECT\s+data, owner_id, is_public/.test(q)) {
      return Promise.resolve([{ data: SOURCE_DATA, owner_id: SOURCE_OWNER, is_public: true }]);
    }
    if (/FROM collaborators/.test(q)) {
      const [shareId, userId] = values as [string, string];
      const match = collaborators.some(
        (c) =>
          shareId === SOURCE_ID && c.user_id === userId && (c.status ?? "accepted") === "accepted",
      );
      return Promise.resolve(match ? [{ one: 1 }] : []);
    }
    if (/INSERT INTO shares/.test(q)) {
      const json = values.find(
        (v) => typeof v === "string" && v.startsWith("{") && v.includes("paste"),
      );
      captured.dataJson = (json as string) ?? null;
      return Promise.resolve([]);
    }
    return Promise.resolve([]);
  };
}

async function fork(userId: string, collaborators: CollaboratorRow[] = []) {
  const captured: { dataJson: string | null } = { dataJson: null };
  vi.mocked(auth).mockResolvedValue({ userId } as never);
  vi.mocked(getDb).mockReturnValue(makeSql(captured, collaborators) as never);
  const res = await POST(
    new Request(`https://x.test/api/share/${SOURCE_ID}/fork`, { method: "POST" }),
    { params: Promise.resolve({ id: SOURCE_ID }) },
  );
  expect(res.status).toBe(200);
  expect(captured.dataJson).toBeTruthy();
  return {
    body: (await res.json()) as { redactedFields: string[] },
    forkedData: JSON.parse(captured.dataJson as string) as Record<string, unknown>,
  };
}

function expectRedacted(forkedData: Record<string, unknown>) {
  const paste = forkedData.paste as string;
  expect(paste).not.toContain("Choice Specs");
  expect(paste).not.toContain("EVs:");
  expect(paste).not.toContain("IVs:");
  expect(paste).not.toContain("Timid Nature");
  // The public shell the forker could already see survives.
  expect(paste).toContain("Miraidon");
  expect(paste).toContain("Ability: Hadron Engine");
  expect(forkedData.privateFields).toBeUndefined();
}

function expectFullFidelity(forkedData: Record<string, unknown>) {
  expect(forkedData.paste).toBe(SECRET_PASTE);
  expect(forkedData.privateFields).toEqual(["item", "evs", "ivs", "nature"]);
}

beforeEach(() => {
  vi.mocked(auth).mockReset();
  vi.mocked(getDb).mockReset();
});

describe("POST /api/share/[id]/fork — who gets an unredacted fork (VGC-345)", () => {
  it("owner forking their own report keeps everything", async () => {
    const { body, forkedData } = await fork(SOURCE_OWNER);
    expectFullFidelity(forkedData);
    expect(body.redactedFields).toEqual([]);
  });

  it("accepted collaborator keeps everything — they already see the full report", async () => {
    const { body, forkedData } = await fork(COLLABORATOR, [
      { user_id: COLLABORATOR, status: "accepted" },
    ]);
    expectFullFidelity(forkedData);
    expect(body.redactedFields).toEqual([]);
  });

  it("collaborator row predating the status column (NULL status) counts as accepted", async () => {
    const { forkedData } = await fork(COLLABORATOR, [{ user_id: COLLABORATOR, status: null }]);
    expectFullFidelity(forkedData);
  });

  it("pending or declined collaborator still gets a redacted fork", async () => {
    for (const status of ["pending", "declined"]) {
      const { body, forkedData } = await fork(PENDING_COLLABORATOR, [
        { user_id: PENDING_COLLABORATOR, status },
      ]);
      expectRedacted(forkedData);
      expect(body.redactedFields).toEqual(["item", "evs", "ivs", "nature"]);
    }
  });

  it("user with no collaborator row still gets a redacted fork", async () => {
    const { body, forkedData } = await fork(STRANGER, [
      // Someone else's accepted row must not entitle this forker.
      { user_id: COLLABORATOR, status: "accepted" },
    ]);
    expectRedacted(forkedData);
    expect(body.redactedFields).toEqual(["item", "evs", "ivs", "nature"]);
  });
});
