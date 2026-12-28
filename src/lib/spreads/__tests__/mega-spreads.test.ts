import { describe, expect, it } from "vitest";

import {
  aggregateMegaSpreads,
  isMegaSet,
  type MegaSpreadRow,
  type MegaSpreadTarget,
} from "@/lib/spreads/mega-spreads";
import { parseShowdownPaste } from "@/lib/parser/showdown-parser";
import { POKEMON_DATA } from "@/lib/data/pokemon";
import {
  getRegMDMegasWithSprites,
  MEGA_BY_KEY,
} from "@/lib/data/mega-pokemon";

/**
 * VGC-430 — the /champions/[pokemon] Mega guide pages carried ~98 characters
 * of unique prose each (just `mega.description`) while their meta description
 * promised "best SP spreads, movesets, damage calcs". This module is the join
 * that closes that gap, so these tests pin the two things that matter:
 *
 *  1. a Mega WITH reports gets its real spread, in SP, with real counts; and
 *  2. a Mega with NO reports gets nothing at all — no group, no percentage,
 *     no fallback spread. Fabricated-but-plausible VGC numbers on 87
 *     prerendered SEO pages would be far worse than thin ones.
 */

const KANGASKHAN: MegaSpreadTarget = {
  dataKey: "kangaskhan-mega",
  baseName: "Kangaskhan",
  megaStone: "Kangaskhanite",
};

/** A Champions paste: the `EVs:` line is already in Stat Points. */
const KANGASKHAN_PASTE = [
  "Kangaskhan @ Kangaskhanite",
  "Ability: Scrappy",
  "Level: 50",
  "EVs: 20 HP / 32 Atk / 14 Spe",
  "Adamant Nature",
  "- Fake Out",
  "- Double-Edge",
  "- Sucker Punch",
  "- Protect",
].join("\n");

function row(id: string, paste: string, overrides: Partial<MegaSpreadRow> = {}): MegaSpreadRow {
  return { id, paste, regulation: "Reg M-D", ...overrides };
}

describe("isMegaSet", () => {
  function monFrom(paste: string) {
    return parseShowdownPaste(paste).pokemon[0];
  }

  it("counts the base species holding this Mega's exact stone", () => {
    expect(isMegaSet(KANGASKHAN, monFrom(KANGASKHAN_PASTE))).toBe(true);
  });

  it("counts the explicit Mega species form", () => {
    expect(
      isMegaSet(KANGASKHAN, monFrom("Kangaskhan-Mega @ Leftovers\nAdamant Nature\n- Protect")),
    ).toBe(true);
  });

  it("ignores the base species without the stone", () => {
    expect(
      isMegaSet(KANGASKHAN, monFrom("Kangaskhan @ Sitrus Berry\nAdamant Nature\n- Protect")),
    ).toBe(false);
  });

  it("never matches a sibling Mega on a prefix (Charizard X vs Y)", () => {
    const y = MEGA_BY_KEY.get("charizard-mega-y")!;
    const xSet = monFrom("Charizard @ Charizardite X\nJolly Nature\n- Flare Blitz");
    const xForm = monFrom("Charizard-Mega-X @ Leftovers\nJolly Nature\n- Flare Blitz");
    expect(isMegaSet(y, xSet)).toBe(false);
    expect(isMegaSet(y, xForm)).toBe(false);
  });

  it("keeps the three stone-sharing Tatsugiri forms apart", () => {
    const curly = MEGA_BY_KEY.get("tatsugiri-curly-mega")!;
    const droopy = MEGA_BY_KEY.get("tatsugiri-droopy-mega")!;
    const droopySet = monFrom("Tatsugiri-Droopy @ Tatsugirinite\nModest Nature\n- Draco Meteor");
    expect(isMegaSet(droopy, droopySet)).toBe(true);
    expect(isMegaSet(curly, droopySet)).toBe(false);
  });
});

describe("aggregateMegaSpreads — real reports", () => {
  const baseStats = POKEMON_DATA["kangaskhan-mega"].baseStats;

  it("reports the paste's own SP numbers, counts and shares", () => {
    const data = aggregateMegaSpreads(KANGASKHAN, baseStats, [
      row("rep-aaa", KANGASKHAN_PASTE, { creatorName: "Ada" }),
      row("rep-bbb", KANGASKHAN_PASTE, { creatorName: "Bo" }),
      row("rep-ccc", KANGASKHAN_PASTE.replace("14 Spe", "14 Def"), { creatorName: "Cy" }),
    ]);

    expect(data.totalReports).toBe(3);
    const top = data.spreads[0];
    // Champions SP, straight from the paste — not re-read as EVs, and not
    // padded out to the 66 SP budget.
    expect(top.unit).toBe("sp");
    expect(top.label).toBe("20 HP / 32 Atk / 14 Spe");
    expect(top.spread).toEqual({ hp: 20, atk: 32, def: 0, spa: 0, spd: 0, spe: 14 });
    expect(top.count).toBe(2);
    expect(top.percentage).toBe(66.7);
    expect(top.nature).toBe("Adamant");
    expect(top.item).toBe("Kangaskhanite");
    expect(top.examples.map((e) => e.id)).toEqual(["rep-aaa", "rep-bbb"]);
  });

  it("derives the level-50 stat line with the Champions SP formula", () => {
    const data = aggregateMegaSpreads(KANGASKHAN, baseStats, [row("rep-aaa", KANGASKHAN_PASTE)]);
    // base 105 HP -> floor((2*105+31)*50/100) + 60 + 20 SP = 120 + 60 + 20
    expect(data.spreads[0].stats).not.toBeNull();
    expect(data.spreads[0].stats!.hp).toBe(200);
    // base 125 Atk, Adamant (x1.1): floor((140 + 5 + 32 SP) * 1.1) = 194
    expect(data.spreads[0].stats!.atk).toBe(194);
  });

  it("leaves the stat line off EV-unit groups and when base stats are missing", () => {
    const classic = aggregateMegaSpreads(KANGASKHAN, baseStats, [
      row("rep-aaa", KANGASKHAN_PASTE.replace("20 HP / 32 Atk / 14 Spe", "252 HP / 252 Atk / 4 Spe"), {
        regulation: "Reg I",
      }),
    ]);
    expect(classic.spreads[0].unit).toBe("ev");
    expect(classic.spreads[0].stats).toBeNull();

    const noBase = aggregateMegaSpreads(KANGASKHAN, null, [row("rep-aaa", KANGASKHAN_PASTE)]);
    expect(noBase.spreads[0].stats).toBeNull();
    // The counts are unaffected by the missing base stats.
    expect(noBase.spreads[0].count).toBe(1);
  });

  it("counts each move once per report", () => {
    const data = aggregateMegaSpreads(KANGASKHAN, baseStats, [
      row("rep-aaa", KANGASKHAN_PASTE),
      row("rep-bbb", KANGASKHAN_PASTE.replace("- Sucker Punch", "- Low Kick")),
    ]);
    const fakeOut = data.moves.find((m) => m.move === "Fake Out");
    expect(fakeOut).toMatchObject({ count: 2, percentage: 100 });
    expect(data.moves.find((m) => m.move === "Low Kick")).toMatchObject({
      count: 1,
      percentage: 50,
    });
    expect(data.moves.every((m) => m.percentage <= 100)).toBe(true);
  });

  it("never pools SP and EV spreads into one group", () => {
    const data = aggregateMegaSpreads(KANGASKHAN, baseStats, [
      row("rep-aaa", KANGASKHAN_PASTE),
      row("rep-bbb", KANGASKHAN_PASTE.replace("20 HP / 32 Atk / 14 Spe", "252 HP / 252 Atk / 4 Spe"), {
        regulation: "Reg I",
      }),
    ]);
    expect(data.spreads).toHaveLength(2);
    expect(new Set(data.spreads.map((s) => s.unit))).toEqual(new Set(["sp", "ev"]));
  });
});

describe("aggregateMegaSpreads — nothing to report", () => {
  const baseStats = POKEMON_DATA["kangaskhan-mega"].baseStats;

  it("invents nothing when no sampled report fields the Mega", () => {
    // Both rows match the SQL prefilter (the stone's name appears in the text)
    // but neither actually fields this Mega.
    const data = aggregateMegaSpreads(KANGASKHAN, baseStats, [
      row("rep-aaa", "Kangaskhanite Enjoyer (Incineroar) @ Safety Goggles\nImpish Nature\n- Fake Out"),
      row("rep-bbb", "Kangaskhan @ Sitrus Berry\nAdamant Nature\n- Protect"),
    ]);

    expect(data).toEqual({
      dataKey: "kangaskhan-mega",
      totalReports: 0,
      spreads: [],
      moves: [],
      unavailable: false,
    });
  });

  it("invents nothing for an empty sample", () => {
    const data = aggregateMegaSpreads(KANGASKHAN, baseStats, []);
    expect(data.totalReports).toBe(0);
    expect(data.spreads).toEqual([]);
    expect(data.moves).toEqual([]);
  });

  it("holds for every prerendered Mega: no rows means no numbers", () => {
    const megas = getRegMDMegasWithSprites();
    // The ticket's 87 prerendered pages.
    expect(megas.length).toBeGreaterThan(0);
    for (const mega of megas) {
      const data = aggregateMegaSpreads(mega, null, []);
      expect(data.spreads).toEqual([]);
      expect(data.moves).toEqual([]);
      expect(data.totalReports).toBe(0);
    }
  });
});
