import { beforeEach, describe, expect, it, vi } from "vitest";

const { renders } = vi.hoisted(() => ({ renders: [] as unknown[] }));
vi.mock("next/og", () => ({
  ImageResponse: vi.fn().mockImplementation(function (element: unknown) {
    renders.push(element);
    return new Response("png");
  }),
}));
vi.mock("@/lib/sharing/og-sprite", () => ({ resolveOgSprite: vi.fn(async () => null), resolveOgPng: vi.fn(async () => null) }));

import { resolveOgPng, resolveOgSprite } from "@/lib/sharing/og-sprite";
import { renderLinkPreview } from "@/lib/sharing/link-preview-image";

const PASTE = [
  "Raichu @ Raichunite Y\nAbility: Lightning Rod\n- Protect",
  "Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out",
].join("\n\n");
const report = { paste: PASTE, teamName: "Snow", creatorName: "Ash", tournamentName: "Cup", placement: "Top 8", tags: { regulation: "Reg M-D" } };
/** A PNG header of 384 x 1200, the shape of the icon sheet. */
const SHEET = `data:image/png;base64,${Buffer.from("89504e470d0a1a0a0000000d4948445200000180000004b0", "hex").toString("base64")}`;

/** Every text and every picture in the element. */
async function draw(data: Record<string, unknown>) {
  await renderLinkPreview(data, "no-store");
  const texts: string[] = [], pictures: string[] = [];
  let lanes = 0;
  const walk = (node: unknown): void => {
    if (typeof node === "string" || typeof node === "number") return void (node !== "" && texts.push(String(node)));
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const { type, props } = node as { type: unknown; props: Record<string, unknown> };
    if (type === "img") pictures.push(String(props.src));
    if (type === "polygon") lanes += 0.5; // the field and its seam
    walk(props.children);
  };
  walk(renders.at(-1));
  return { texts, pictures, lanes };
}

beforeEach(() => {
  renders.length = 0;
  vi.clearAllMocks();
});

describe("renderLinkPreview", () => {
  it("shows the title, the credits, the placement, the regulation, and each form with its ability and item", async () => {
    const { texts, lanes } = await draw(report);
    expect(texts).toEqual([
      "Snow", "by Ash  \u00b7  Cup", "Top 8", "Reg M-D",
      "Mega Raichu Y", "No Guard", "Raichunite Y",
      "Incineroar", "Intimidate", "Sitrus Berry",
      "VGC Team Report", "pokemonvgcteamreport.com",
    ]);
    expect(lanes).toBe(2);
    expect(vi.mocked(resolveOgSprite).mock.calls.map(([species]) => species)).toEqual(["raichu-mega-y", "Incineroar"]);
  });

  it.each([[["item"]], ["not a list"]])("gives away no item, stone, Mega or Mega ability when privateFields is %j", async (privateFields) => {
    for (const paste of [PASTE, PASTE.replace("Lightning Rod", "No Guard")]) {
      const { texts } = await draw({ ...report, paste, privateFields });
      expect(texts).toContain("Raichu");
      expect(texts).toContain("Intimidate");
      expect(texts.join("|")).not.toMatch(/raichunite|mega|sitrus|no guard/i);
    }
    expect(vi.mocked(resolveOgSprite)).not.toHaveBeenCalledWith("raichu-mega-y");
    expect(resolveOgPng).not.toHaveBeenCalled(); // no icon either
  });

  it("shows no ability that the author left out of the paste", async () => {
    const { texts } = await draw({ paste: "Incineroar @ Sitrus Berry\n- Fake Out" });
    expect(texts).toEqual(["VGC team", "Incineroar", "Sitrus Berry", "VGC Team Report", "pokemonvgcteamreport.com"]);
  });

  it("puts the icon of a known item beside its name, and draws the rest without art or icons", async () => {
    expect((await draw(report)).pictures).toEqual([]);
    vi.mocked(resolveOgPng).mockResolvedValueOnce(SHEET);
    expect((await draw({ ...report, paste: `${PASTE}\n\nGarchomp @ Made Up Thing\n- Protect` })).pictures).toEqual([SHEET, SHEET]);
  });

  it("survives a report with no team and with fields of the wrong type", async () => {
    const { texts, lanes } = await draw({ paste: 7, teamName: 3, tags: null, placement: {} });
    expect(texts).toEqual(["VGC team", "VGC Team Report", "pokemonvgcteamreport.com"]);
    expect(lanes).toBe(1);
  });
});
