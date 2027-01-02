import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/components/report/PokemonSprite", () => ({ PokemonSprite: () => null }));
vi.mock("@/components/tournaments/CopyTeamButton", () => ({ CopyTeamButton: ({ paste }: { paste: string }) => <button>{paste}</button> }));
vi.mock("@/app/q/[id]/ClaimQuickShare", () => ({ ClaimQuickShare: () => null }));

import { getDb } from "@/lib/db";
import { applyPrivateFieldRedaction } from "@/lib/sharing/redact-paste";
import { validateQuickPaste } from "@/lib/sharing/quick-share";
import QuickSharePage from "@/app/q/[id]/page";

const PASTE = "Garchomp @ Life Orb\nAbility: Rough Skin\nEVs: 252 Atk / 252 Spe\nJolly Nature\nIVs: 7 SpA\n- Earthquake";

async function view(paste: string) {
  vi.mocked(getDb).mockReturnValue((async () => [{ paste, expires_at: "2027-01-01T00:00:00Z", owner_hash: "x", claimed_share_id: null }]) as never);
  return renderToStaticMarkup(await QuickSharePage({ params: Promise.resolve({ id: "a".repeat(32) }) }));
}

it("shows a recipient the full set when nothing is hidden", async () => {
  const html = await view(PASTE);
  for (const text of ["Life Orb", "252 Atk", "Jolly Nature", "7 SpA"]) expect(html).toContain(text);
});

it("shows a recipient nothing about hidden fields, not even a default nature", async () => {
  const { data } = applyPrivateFieldRedaction({ paste: PASTE, privateFields: ["evs", "ivs", "nature", "item"] });
  // The endpoint must accept a redacted paste.
  const html = await view(validateQuickPaste(data.paste));
  expect(html).toContain("Garchomp");
  expect(html).toContain("- Earthquake");
  expect(html).not.toMatch(/Life Orb|EVs|IVs|Nature/);
});

it("shows a recipient every nicknamed Pokemon and none of the hidden items", async () => {
  const paste = "252 HP (Pikachu) @ Light Ball\nEVs: 252 Spe\n- Protect\n\n- Ace (Entei) @\u2028\u2028Choice Band\n- Protect\n\nDialga @\u2028Adamant\u2028Orb\n- Protect";
  const { data } = applyPrivateFieldRedaction({ paste, privateFields: ["evs", "ivs", "nature", "item"] });
  const html = await view(validateQuickPaste(data.paste));
  for (const species of ["Pikachu", "Entei", "Dialga"]) expect(html).toContain(species);
  expect(html).not.toMatch(/Light|Ball|Choice|Band|Adamant|Orb|252 Spe/);
});

it("states a nature only for the Pokemon that has one", async () => {
  const html = await view("Pikachu\nTimid Nature\n- Protect\n\nRaichu\n- Protect");
  expect(html).toContain("Timid Nature");
  expect(html).not.toContain("Serious");
});

it("offers a copy of exactly the paste that it shows", async () => {
  const html = await view("Pikachu\n- Protect");
  expect(html).toContain("<button>Pikachu\n- Protect</button>");
});
