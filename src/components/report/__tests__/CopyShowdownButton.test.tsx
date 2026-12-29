// @vitest-environment jsdom
import { act, createElement, useEffect, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Only the edges are faked (auth, database, cache, router); the share route's
// redaction, the client fetch/validation, the parser and the report are real.
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, userId: null }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams("s=abcd1234") }));
vi.mock("@/lib/security/api-guard", () => ({ apiGuard: vi.fn(async () => null) }));
vi.mock("@/lib/cache", () => ({
  cacheGet: vi.fn(async () => null),
  cacheSet: vi.fn(async () => undefined),
  CacheKeys: { share: (id: string) => `share:${id}` },
  CacheTTL: { SHARE_PUBLIC: 300 },
}));
vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));

import { auth } from "@clerk/nextjs/server";
import { GET } from "@/app/api/share/[id]/route";
import { PrintContext } from "@/components/ui/print-context";
import { analyzeTeam } from "@/lib/analysis/analyze-team";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { useShareUrl } from "@/hooks/useShareUrl";
import { useTeamReport } from "@/hooks/useTeamReport";
import { getDb } from "@/lib/db";
import { TeamOverview } from "../TeamOverview";
import { TeamReport } from "../TeamReport";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PASTE = `Garchomp @ Life Orb
Ability: Rough Skin
Tera Type: Fire
EVs: 4 HP / 252 Atk / 252 Spe
Jolly Nature
- Earthquake
- Dragon Claw
- Protect
- Swords Dance

Incineroar (M) @ Sitrus Berry
Ability: Intimidate
Tera Type: Water
EVs: 252 HP / 4 Def / 252 SpD
Careful Nature
IVs: 0 Spe
- Fake Out
- Flare Blitz
- Parting Shot
- Knock Off`;

const noop = () => {};
let container: HTMLElement;
let root: Root;

/** Renders the real overview from a paste, the way the report page builds it. */
function renderOverview(paste: string, props: Partial<ComponentProps<typeof TeamOverview>> = {}, print = false) {
  const { pokemon } = analyzeTeam(parseShowdownPaste(paste));
  const overview = createElement(TeamOverview, {
    pokemon,
    creatorMode: false,
    speciesKeys: pokemon.map((p) => p.parsed.species),
    roles: {},
    onRoleChange: noop,
    summary: "",
    onSummaryChange: noop,
    isReadOnly: true,
    ...props,
  });
  act(() => root.render(createElement(PrintContext.Provider, { value: print }, overview)));
}

const copyButton = () => container.querySelector<HTMLButtonElement>('button[aria-label="Copy for Showdown"]');
const announced = () => container.querySelector('[aria-live="polite"]')?.textContent;
const clickCopy = () => act(async () => copyButton()!.click());

function stubClipboard(writeText?: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    value: writeText && { writeText },
    configurable: true,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("Copy for Showdown", () => {
  it.each([
    ["read-only viewer", { isReadOnly: true, creatorMode: false }],
    ["read-only viewer with a rental code", { isReadOnly: true, creatorMode: false, rentalCode: "ABC123" }],
    ["editor", { isReadOnly: false, creatorMode: true }],
  ])("copies the whole team as a Showdown paste for a %s", async (_name, props) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    renderOverview(PASTE, props);

    await clickCopy();

    expect(writeText).toHaveBeenCalledExactlyOnceWith(PASTE);
  });

  it("announces the copy, then resets after 2 seconds", async () => {
    stubClipboard(() => Promise.resolve());
    renderOverview(PASTE);
    expect(announced()).toBe("");

    await clickCopy();
    expect(announced()).toBe("Copied");

    act(() => vi.advanceTimersByTime(2000));
    expect(announced()).toBe("");
  });

  it.each([
    ["is rejected", () => Promise.reject(new Error("denied"))],
    ["is missing", undefined],
  ])("shows an error when the clipboard %s, and recovers on retry", async (_name, writeText) => {
    stubClipboard(writeText);
    renderOverview(PASTE);

    await clickCopy();
    expect(announced()).toContain("Couldn't copy");

    stubClipboard(() => Promise.resolve());
    await clickCopy();
    expect(announced()).toBe("Copied");
  });

  it("is left out of the PDF export", () => {
    renderOverview(PASTE, { rentalCode: "ABC123" }, true);
    expect(container.textContent).toContain("ABC123");
    expect(copyButton()).toBeNull();
  });
});

/** The share page's data path: fetch the share, parse its paste, render the report (as useHomePage does). */
function SharedReport() {
  const { sharedState, redactedFields } = useShareUrl();
  const { analysis, parseTeam } = useTeamReport(false);
  useEffect(() => {
    if (sharedState) parseTeam(sharedState.paste);
  }, [sharedState, parseTeam]);
  if (!analysis) return null;
  return createElement(TeamReport, {
    analysis,
    redactedFields,
    currentSlide: 0,
    creatorMode: false,
    isReadOnly: true,
    speciesKeys: analysis.pokemon.map((p) => p.parsed.species),
    notes: {},
    onNoteChange: noop,
    calcs: {},
    onAddCalc: noop,
    onRemoveCalc: noop,
    onEditCalc: noop,
    roles: {},
    onRoleChange: noop,
    teamSummary: "",
    onTeamSummaryChange: noop,
  });
}

describe("Copy for Showdown on a shared report", () => {
  /** Opens a stored public report through the real share route and returns what the button copies. */
  async function copyFromSharedReport(privateFields: string[], userId: string | null = null) {
    vi.useRealTimers();
    const row = {
      data: { paste: PASTE, privateFields, creatorName: "Trainer", notes: {}, matchupPlans: [] },
      edit_token: "token",
      version: 1,
      is_public: true,
      is_unlisted: false,
      owner_id: "owner-1",
      forked_from_id: null,
    };
    vi.mocked(auth).mockResolvedValue({ userId } as never);
    vi.mocked(getDb).mockReturnValue((async (strings: TemplateStringsArray) =>
      /FROM shares WHERE id/.test(strings.join("?")) ? [row] : []) as never);
    vi.stubGlobal("fetch", (url: string) =>
      GET(new Request(`https://x.test${url}`), { params: Promise.resolve({ id: "abcd1234" }) }));
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);

    act(() => root.render(createElement(SharedReport)));
    await vi.waitFor(async () => {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
      expect(copyButton()).not.toBeNull();
    }, 4000);
    await clickCopy();
    return writeText.mock.calls[0][0] as string;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState({}, "", "/");
  });

  const withoutLines = (pattern: RegExp) => PASTE.split("\n").filter((line) => !pattern.test(line)).join("\n");

  it.each([
    ["nature", withoutLines(/ Nature$/)],
    ["evs", withoutLines(/^EVs:/)],
    ["ivs", withoutLines(/^IVs:/)],
    ["item", PASTE.replace(/ @ .*/g, "")],
  ])("leaves out only the hidden field when the creator hid %s", async (field, expected) => {
    expect(await copyFromSharedReport([field])).toBe(expected);
  });

  it("copies no Nature, EVs, IVs or item when all are hidden", async () => {
    const copied = await copyFromSharedReport(["evs", "ivs", "nature", "item"]);
    expect(copied).toContain("Garchomp");
    expect(copied).toContain("- Fake Out");
    expect(copied).not.toMatch(/Nature|EVs:|IVs:|@/);
  });

  it("still gives the owner the full team", async () => {
    expect(await copyFromSharedReport(["evs", "ivs", "nature", "item"], "owner-1")).toBe(PASTE);
  });
});
