/**
 * Regression tests for the version-compare fetch, which read
 * `await res.json() as { data: ShareableState }` while the two sibling
 * `ShareableState`-from-network paths both validated against
 * `ShareableStateSchema`.
 */
import { describe, expect, it, vi } from "vitest";

// `parseVersionSnapshot` pulls in the `useShareUrl` module for
// `parseFetchedShareState`; these imports only need to resolve.
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, userId: null }) }));

import { parseVersionSnapshot } from "@/components/home/version-snapshot";

const STATE = {
  paste: "Garchomp @ Life Orb\nAbility: Rough Skin\n- Earthquake",
  notes: {},
  matchupPlans: [],
};

describe("parseVersionSnapshot", () => {
  it("accepts a well-formed snapshot", async () => {
    const snapshot = await parseVersionSnapshot({ data: STATE, editorName: "Trainer" });
    expect(snapshot?.data.paste).toBe(STATE.paste);
    expect(snapshot?.editorName).toBe("Trainer");
  });

  it("normalises a missing or non-string editorName to null", async () => {
    expect((await parseVersionSnapshot({ data: STATE }))?.editorName).toBeNull();
    expect((await parseVersionSnapshot({ data: STATE, editorName: null }))?.editorName).toBeNull();
    expect((await parseVersionSnapshot({ data: STATE, editorName: 42 }))?.editorName).toBeNull();
  });

  it("rejects a snapshot whose state fails ShareableStateSchema", async () => {
    expect(await parseVersionSnapshot({ data: { ...STATE, notes: "not a map" } })).toBeNull();
    expect(await parseVersionSnapshot({ data: { notes: {}, matchupPlans: [] } })).toBeNull();
  });

  it("rejects a snapshot with no state at all", async () => {
    expect(await parseVersionSnapshot({ editorName: "Trainer" })).toBeNull();
    expect(await parseVersionSnapshot({ data: null })).toBeNull();
    expect(await parseVersionSnapshot({ data: "a string" })).toBeNull();
  });

  it("rejects a non-object envelope", async () => {
    expect(await parseVersionSnapshot(null)).toBeNull();
    expect(await parseVersionSnapshot(undefined)).toBeNull();
    expect(await parseVersionSnapshot([{ data: STATE }])).toBeNull();
    expect(await parseVersionSnapshot("nope")).toBeNull();
  });
});
