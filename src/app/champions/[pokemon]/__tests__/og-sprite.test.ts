import { describe, expect, it } from "vitest";
import { CHAMPIONS_REG_MD_ONLY_MEGAS, getRegMDMegasWithSprites } from "@/lib/data/mega-pokemon";
import { INDY_TOP_CUT } from "@/data/indy-top-cut";
import { homeSpriteUrl, resolveSlug } from "@/lib/utils/sprite-slug";
import { ogSpriteCandidates } from "@/lib/sharing/og-sprite";
import { megaGuideSpecies } from "../og-sprite";

const megaGuideSpriteUrl = (slug: string) => homeSpriteUrl(megaGuideSpecies(slug));

const SPRITES = "https://play.pokemonshowdown.com/sprites";
const HOME = `${SPRITES}/home`;

describe("Mega guide og:image sprite (regression: route slug used as sprite name)", () => {
  it("asks for the data-key sprite, not home/mega-<name>.png", () => {
    expect(megaGuideSpriteUrl("mega-garchomp")).toBe(`${HOME}/garchomp-mega.png`);
    expect(megaGuideSpriteUrl("mega-kangaskhan")).toBe(`${HOME}/kangaskhan-mega.png`);
  });

  it("joins lettered Megas the way Showdown does", () => {
    expect(megaGuideSpriteUrl("mega-charizard-y")).toBe(`${HOME}/charizard-megay.png`);
    expect(megaGuideSpriteUrl("mega-charizard-x")).toBe(`${HOME}/charizard-megax.png`);
  });

  it("never emits a mega-prefixed sprite name for any published Mega guide", () => {
    // The published guides are whatever generateStaticParams renders, and that
    // is getRegMDMegasWithSprites() (page.tsx) — M-D is the live regulation and
    // the widest set. Iterating the narrower M-C set left the six newest Megas
    // unguarded, so assert they are in the set being checked.
    const megas = getRegMDMegasWithSprites();
    expect(megas.map((m) => m.dataKey)).toEqual(
      expect.arrayContaining([...CHAMPIONS_REG_MD_ONLY_MEGAS]),
    );
    for (const mega of megas) {
      const url = megaGuideSpriteUrl(mega.slug);
      expect(url, mega.slug).toBe(`${HOME}/${resolveSlug(mega.dataKey)}.png`);
      expect(url, mega.slug).not.toContain("/home/mega-");
    }
  });

  it("keeps the Tatsugiri Megas' hand-mapped joined sprite names through the OG chain", () => {
    // These three are the only published guides whose sprite name cannot be
    // derived from the data key: Showdown joins form + "mega", so the slug is
    // hand-mapped in sprite-slug.ts. Literal URLs on purpose — comparing
    // against resolveSlug() would still pass with the mapping deleted and the
    // og:image would 404 unnoticed. Showdown only has these in `gen5`, so the
    // joined name has to survive the whole HOME → dex → gen5 candidate chain
    // that opengraph-image.tsx feeds to resolveOgSprite.
    const forms = [
      ["mega-tatsugiri-curly", "tatsugiri-curlymega"],
      ["mega-tatsugiri-droopy", "tatsugiri-droopymega"],
      ["mega-tatsugiri-stretchy", "tatsugiri-stretchymega"],
    ] as const;
    for (const [routeSlug, joined] of forms) {
      expect(megaGuideSpriteUrl(routeSlug), routeSlug).toBe(`${HOME}/${joined}.png`);
      expect(ogSpriteCandidates(megaGuideSpecies(routeSlug)), routeSlug).toEqual([
        `${SPRITES}/home/${joined}.png`,
        `${SPRITES}/dex/${joined}.png`,
        `${SPRITES}/gen5/${joined}.png`,
      ]);
    }
  });

  it("falls back to slugging the param for an unknown route slug", () => {
    expect(megaGuideSpriteUrl("not-a-mega")).toBe(`${HOME}/not-a-mega.png`);
  });
});

describe("Indy top-cut sprites (regression: tapu-fini.png 404)", () => {
  it("uses Showdown's joined names for the Tapus", () => {
    expect(homeSpriteUrl("Tapu Fini")).toBe(`${HOME}/tapufini.png`);
    expect(homeSpriteUrl("Tapu Koko")).toBe(`${HOME}/tapukoko.png`);
    expect(homeSpriteUrl("Tapu Lele")).toBe(`${HOME}/tapulele.png`);
  });

  it("gives every listed species a sprite name with no space or tapu- hyphen", () => {
    for (const species of new Set(INDY_TOP_CUT.flatMap((entry) => entry.species))) {
      const url = homeSpriteUrl(species);
      expect(url, species).toMatch(/\/home\/[a-z0-9-]+\.png$/);
      expect(url, species).not.toContain("tapu-");
    }
  });
});
