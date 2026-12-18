import { describe, it, expect } from "vitest";
import {
  CHAMPIONS_MC_DEX,
  CHAMPIONS_MD_DEX,
  CHAMPIONS_MD_BASE_ADDITIONS,
  getChampionsDex,
} from "../champions-dex";
import { MEGA_BY_KEY, CHAMPIONS_REG_MD_MEGAS, CHAMPIONS_REG_MC_MEGAS, getRegMDMegasWithSprites } from "../mega-pokemon";
import { isChampionsFormat, REGULATIONS } from "../tags";
import { detectMegaFromItem } from "@/lib/utils/mega-detect";
import { resolveSlug } from "@/lib/utils/sprite-slug";
import { lookupPokemon } from "../pokemon";

describe("Reg M-D dex", () => {
  it("is a strict superset of Reg M-C — nothing rotated out", () => {
    const missing = [...CHAMPIONS_MC_DEX].filter((k) => !CHAMPIONS_MD_DEX.has(k));
    expect(missing).toEqual([]);
    expect([...CHAMPIONS_REG_MC_MEGAS].every((k) => CHAMPIONS_REG_MD_MEGAS.has(k))).toBe(true);
  });

  it("adds the 24 newly legal Pokémon, none of them already M-C legal", () => {
    expect(CHAMPIONS_MD_BASE_ADDITIONS.size).toBe(27); // 24 + Tatsugiri curly/droopy/stretchy aliases
    for (const key of CHAMPIONS_MD_BASE_ADDITIONS) {
      expect(CHAMPIONS_MC_DEX.has(key), `${key} was already M-C legal`).toBe(false);
    }
    expect(CHAMPIONS_MD_DEX.has("greninja-ash")).toBe(false);
  });

  it("is what getChampionsDex returns for Reg M-D, and M-C keeps its own dex", () => {
    expect(getChampionsDex("Reg M-D")).toBe(CHAMPIONS_MD_DEX);
    expect(getChampionsDex("Reg M-C")).toBe(CHAMPIONS_MC_DEX);
  });
});

describe("Reg M-D format plumbing", () => {
  it("is a selectable Champions format next to M-C", () => {
    expect(isChampionsFormat("Reg M-D")).toBe(true);
    expect(isChampionsFormat("Reg M-C")).toBe(true);
    expect(REGULATIONS).toContain("Reg M-D");
    expect(REGULATIONS).toContain("Reg M-C");
  });

  it("resolves Tatsugirinite to the holder's own Tatsugiri form", () => {
    expect(detectMegaFromItem("Tatsugirinite", "Tatsugiri")?.dataKey).toBe("tatsugiri-curly-mega");
    expect(detectMegaFromItem("Tatsugirinite", "Tatsugiri-Droopy")?.dataKey).toBe("tatsugiri-droopy-mega");
    expect(detectMegaFromItem("Tatsugirinite", "Tatsugiri-Stretchy")?.dataKey).toBe("tatsugiri-stretchy-mega");
    expect(detectMegaFromItem("Heatranite", "Heatran")?.dataKey).toBe("heatran-mega");
  });

  it("uses Showdown's joined sprite slug for the Tatsugiri Megas", () => {
    expect(resolveSlug("tatsugiri-curly-mega")).toBe("tatsugiri-curlymega");
    expect(resolveSlug("Tatsugiri-Droopy-Mega")).toBe("tatsugiri-droopymega");
  });

  it("has Champions stats and abilities for every new Mega", () => {
    expect(lookupPokemon("Heatran-Mega")?.abilities).toEqual(["Water Compaction"]);
    expect(lookupPokemon("Tatsugiri-Curly-Mega")?.abilities).toEqual(["Special Order"]);
    expect(lookupPokemon("Latias-Mega")?.baseStats).toEqual({ hp: 80, atk: 100, def: 120, spa: 140, spd: 150, spe: 110 });
    expect(getRegMDMegasWithSprites().map((m) => m.slug)).toEqual(
      expect.arrayContaining(["mega-latias", "mega-latios", "mega-heatran", "mega-tatsugiri-curly"]),
    );
  });
});

describe("Champions roster coverage", () => {
  it("resolves stats for every roster key through M-D", () => {
    expect([...CHAMPIONS_MD_DEX].filter(key => !lookupPokemon(key))).toEqual([]);
    expect(lookupPokemon("Tatsugiri-Curly")).toEqual(lookupPokemon("Tatsugiri"));
    expect(resolveSlug("Tatsugiri-Curly")).toBe("tatsugiri");
    expect(resolveSlug("Greninja-Bond")).toBe("greninja");
  });

  it("keeps launch forms and Watchog available in every rotation", () => {
    expect(REGULATIONS).toContain("Reg J");
    for (const reg of REGULATIONS.filter(isChampionsFormat)) {
      const dex = getChampionsDex(reg);
      for (const key of ["watchog", "basculegion-f", "meowstic-f", "lycanroc-dusk", "lycanroc-midnight",
        "gourgeist-small", "gourgeist-large", "gourgeist-super", "floette-eternal"]) {
        expect(dex.has(key), `${reg}: ${key}`).toBe(true);
      }
      expect(dex.has("patrat")).toBe(false);
      expect(dex.has("floette")).toBe(false);
    }
  });
});

it("uses the Mega ability rather than the base ability across the M-D roster", () => {
  for (const key of CHAMPIONS_REG_MD_MEGAS) {
    expect(lookupPokemon(key)?.abilities, key).toEqual([MEGA_BY_KEY.get(key)?.ability]);
  }
  expect(lookupPokemon("Starmie-Mega")?.baseStats.atk).toBe(100);
  expect(lookupPokemon("Indeedee-F")?.baseStats.spd).toBe(105);
  expect(lookupPokemon("Palafin")?.baseStats.atk).toBe(70);
  expect(lookupPokemon("Palafin-Hero")?.baseStats.atk).toBe(160);
});
