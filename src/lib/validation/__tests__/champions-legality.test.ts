import { describe, it, expect } from "vitest";
import { validateChampionsTeam } from "../champions-legality";
import type { ParsedPokemon } from "@/lib/types/pokemon";

function makePokemon(overrides: Partial<ParsedPokemon> = {}): ParsedPokemon {
  return {
    species: "Incineroar",
    nickname: null,
    gender: null,
    item: "Sitrus Berry",
    ability: "Intimidate",
    level: 50,
    teraType: null,
    shiny: false,
    evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 4 },
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    nature: "Careful",
    moves: ["Fake Out", "Flare Blitz", "Knock Off", "Parting Shot"],
    ...overrides,
  };
}

function makeTeam(count = 6): ParsedPokemon[] {
  const species = ["Incineroar", "Whimsicott", "Garchomp", "Kingambit", "Arcanine", "Tsareena"];
  const items = ["Sitrus Berry", "Focus Sash", "Life Orb", "Lum Berry", "Shuca Berry", "Miracle Seed"];
  return species.slice(0, count).map((s, i) => makePokemon({ species: s, item: items[i] }));
}

describe("validateChampionsTeam", () => {
  it("returns legal for a valid 6-mon Champions team", () => {
    const result = validateChampionsTeam(makeTeam());
    expect(result.legal).toBe(true);
    expect(result.issues.filter((i) => i.severity === "error")).toHaveLength(0);
  });

  it("warns when team has fewer than 6 Pokemon", () => {
    const result = validateChampionsTeam(makeTeam(4));
    expect(result.issues.some((i) => i.severity === "warning" && i.message.includes("4 Pokemon"))).toBe(true);
  });

  it("flags Species Clause violations", () => {
    const team = makeTeam();
    team[5] = makePokemon({ species: "Incineroar", item: "Leftovers" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.includes("Species Clause"))).toBe(true);
  });

  it("flags Item Clause violations", () => {
    const team = makeTeam();
    team[1] = makePokemon({ species: "Whimsicott", item: "Sitrus Berry" }); // duplicate of team[0]
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.includes("Item Clause"))).toBe(true);
  });

  it("names every restricted Pokemon as banned, without a slot count (VGC-428)", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Kyogre", item: "Mystic Water" });
    team[1] = makePokemon({ species: "Groudon", item: "Assault Vest" });
    team[2] = makePokemon({ species: "Rayquaza", item: "Life Orb" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.startsWith("Restricted Pokemon are banned") && i.message.endsWith("Kyogre, Groudon, Rayquaza"))).toBe(true);
  });

  it("names form variants like Zygarde-10% as restricted", () => {
    // Regression: -10/-50/-complete/-terastal/-stellar suffixes escaped
    // getRestrictedBase, so they were not named.
    const team = makeTeam();
    team[0] = makePokemon({ species: "Zygarde-10%", item: "Mystic Water" });
    team[1] = makePokemon({ species: "Terapagos-Terastal", item: "White Herb" });
    team[2] = makePokemon({ species: "Kyogre", item: "Leftovers" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.startsWith("Restricted Pokemon are banned") && i.message.endsWith("Zygarde-10%, Terapagos-Terastal, Kyogre"))).toBe(true);
  });

  it("rejects one or two restricted Pokémon and never shows a free slot (VGC-428)", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Kyogre", item: "Mystic Water" });
    team[1] = makePokemon({ species: "Groudon", item: "White Herb" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.filter((i) => i.message.includes("not available"))).toHaveLength(2);
    expect(result.issues.some((i) => i.severity === "info" && i.message.startsWith("Restricted Pokemon are banned") && i.message.endsWith("Kyogre, Groudon"))).toBe(true);
    expect(result.issues.some((i) => i.message.includes("/2"))).toBe(false);
  });

  it("allows multiple Mega Stones on one team (only one can Mega Evolve per battle)", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Kangaskhan", item: "Kangaskhanite" });
    // team[2] is Garchomp by default; swap its item to Garchompite
    team[2] = makePokemon({ species: "Garchomp", item: "Garchompite" });
    const result = validateChampionsTeam(team);
    expect(result.issues.some((i) => i.message.includes("Only 1 Mega Evolution"))).toBe(false);
    expect(
      result.issues.some(
        (i) =>
          i.severity === "info" &&
          i.message.includes("Kangaskhan") &&
          i.message.includes("Garchomp") &&
          i.message.includes("only one"),
      ),
    ).toBe(true);
  });

  it("allows exactly 1 Mega Stone", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Kangaskhan", item: "Kangaskhanite" });
    const result = validateChampionsTeam(team);
    expect(result.issues.filter((i) => i.severity === "error")).toHaveLength(0);
    expect(result.issues.some((i) => i.severity === "info" && i.message.includes("Mega Evolution: Kangaskhan"))).toBe(true);
  });

  it("flags Z-Crystals", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Incineroar", item: "Firium Z" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.includes("Z-Crystals are not allowed"))).toBe(true);
  });

  it("flags Pokemon not in Champions dex", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Pikachu-Starter", item: "Light Ball" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.includes("not available in Champions"))).toBe(true);
  });

  it("flags EV totals over 510", () => {
    const team = makeTeam();
    team[0] = makePokemon({ evs: { hp: 252, atk: 252, def: 252, spa: 0, spd: 0, spe: 0 } });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.some((i) => i.message.includes("EV total") && i.message.includes("exceeds"))).toBe(true);
  });

  it("reads SP-style spreads (total ≤ 66, stats ≤ 32) as SP and does not emit the /512 warning", () => {
    const team = makeTeam();
    // SP values pasted into the EVs line — 22+11+24+4+5 = 66 SP
    team[0] = makePokemon({ evs: { hp: 22, atk: 0, def: 11, spa: 24, spd: 4, spe: 5 } });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(true);
    expect(result.issues.some((i) => i.message.includes("446 more available"))).toBe(false);
    expect(result.issues.some((i) => i.message.includes("66 EVs allocated"))).toBe(false);
  });

  it("flags SP under-allocation with SP terminology", () => {
    const team = makeTeam();
    team[0] = makePokemon({ evs: { hp: 20, atk: 0, def: 10, spa: 20, spd: 0, spe: 0 } }); // 50 SP
    const result = validateChampionsTeam(team);
    expect(
      result.issues.some(
        (i) =>
          i.severity === "info" &&
          i.message.includes("50/66 SP allocated") &&
          i.message.includes("16 more available"),
      ),
    ).toBe(true);
  });

  it("keeps traditional EV spreads on the EV path (any stat over 32 disambiguates)", () => {
    const team = makeTeam();
    // Classic 252/252/4 spread — unambiguously EVs because 252 > 32.
    team[0] = makePokemon({ evs: { hp: 252, atk: 0, def: 4, spa: 0, spd: 252, spe: 0 } });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(true);
    expect(
      result.issues.some((i) => i.severity === "info" && i.message.includes("508 EVs allocated")),
    ).toBe(true);
  });

  describe("regression: the 66 SP budget had no code path that could emit an error", () => {
    // The SP branch was only entered when the spread was *already* within
    // budget (total <= 66 && every value <= 32), so the cap CLAUDE.md names as
    // a Champions rule could never fire: 67 SP validated clean and was even
    // told it had "443 more available" EVs. Unit detection is now shared with
    // convertToChampionsSp and decides units, not legality.
    it("flags a 67 SP spread as over budget by 1 SP", () => {
      const team = makeTeam();
      // 32 + 32 + 3 = 67 SP — one point over.
      team[0] = makePokemon({ evs: { hp: 32, atk: 32, def: 0, spa: 0, spd: 0, spe: 3 } });
      const result = validateChampionsTeam(team);
      expect(result.legal).toBe(false);
      expect(
        result.issues.some(
          (i) => i.severity === "error" && i.message.includes("67/66 SP — over budget by 1 SP"),
        ),
      ).toBe(true);
      // And the old tell is gone: no EV-budget advice on this SP spread
      // (it used to read "67 EVs allocated — 443 more available").
      const incineroar = result.issues.filter((i) => i.pokemon === "Incineroar");
      expect(incineroar.some((i) => i.message.includes("EVs allocated"))).toBe(false);
    });

    it("flags a 96 SP spread as over budget by 30 SP", () => {
      const team = makeTeam();
      team[0] = makePokemon({ evs: { hp: 32, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 } });
      const result = validateChampionsTeam(team);
      expect(result.legal).toBe(false);
      expect(
        result.issues.some(
          (i) => i.severity === "error" && i.message.includes("96/66 SP — over budget by 30 SP"),
        ),
      ).toBe(true);
    });

    it("still accepts an exactly-66 SP spread with no issue at all", () => {
      const team = makeTeam();
      team[0] = makePokemon({ evs: { hp: 32, atk: 32, def: 0, spa: 0, spd: 0, spe: 2 } });
      const result = validateChampionsTeam(team);
      expect(result.legal).toBe(true);
      expect(result.issues.some((i) => i.message.includes("SP"))).toBe(false);
    });

    it("leaves a classic EV spread on the EV path", () => {
      const team = makeTeam();
      team[0] = makePokemon({ evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 4 } });
      const result = validateChampionsTeam(team);
      expect(result.legal).toBe(true);
      expect(result.issues.some((i) => i.message.includes("over budget"))).toBe(false);
    });
  });

  describe("regression: a real EV line under the 32 cap was read verbatim as SP", () => {
    // Unit detection briefly used per-stat magnitude alone, so an ordinary EV
    // line whose every value sat at or below 32 was read as SP whatever its
    // total. `EVs: 28 HP / 28 Def / 20 SpD` is 76 EVs — a legal, if frugal,
    // EV spread — and it was reported as "76/66 SP — over budget by 10 SP".
    it("does not accuse a 76-EV spread of being 10 SP over budget", () => {
      const team = makeTeam();
      team[0] = makePokemon({ evs: { hp: 28, atk: 0, def: 28, spa: 0, spd: 20, spe: 0 } });
      const result = validateChampionsTeam(team);
      expect(result.legal).toBe(true);
      const incineroar = result.issues.filter((i) => i.pokemon === "Incineroar");
      expect(incineroar.some((i) => i.message.includes("over budget"))).toBe(false);
      expect(incineroar.some((i) => i.message.includes("SP"))).toBe(false);
      // It is validated as what it is: an under-invested EV spread.
      expect(
        incineroar.some(
          (i) =>
            i.severity === "info" &&
            i.message.includes("76 EVs allocated") &&
            i.message.includes("434 more available"),
        ),
      ).toBe(true);
    });

    it("still flags an over-budget spread that is recognisably SP", () => {
      const team = makeTeam();
      // 30 / 30 / 11 = 71. No stat on the 32 cap, but 11 is not a multiple of
      // 4, so it cannot be a sensible EV figure — this is an SP spread.
      team[0] = makePokemon({ evs: { hp: 30, atk: 30, def: 0, spa: 0, spd: 0, spe: 11 } });
      const result = validateChampionsTeam(team);
      expect(result.legal).toBe(false);
      expect(
        result.issues.some(
          (i) => i.severity === "error" && i.message.includes("71/66 SP — over budget by 5 SP"),
        ),
      ).toBe(true);
    });
  });

  it("treats Mega forms as same species for Species Clause", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Kangaskhan", item: "Kangaskhanite" });
    team[5] = makePokemon({ species: "Kangaskhan-Mega", item: "Leftovers" });
    const result = validateChampionsTeam(team);
    expect(result.issues.some((i) => i.message.includes("Species Clause"))).toBe(true);
  });

  it("accepts Rotom appliance forms (Wash/Heat/Mow/Fan/Frost)", () => {
    for (const form of ["Rotom-Wash", "Rotom-Heat", "Rotom-Mow", "Rotom-Fan", "Rotom-Frost"]) {
      const team = makeTeam();
      team[0] = makePokemon({ species: form, item: "Sitrus Berry" });
      const result = validateChampionsTeam(team);
      const dexErrors = result.issues.filter(
        (i) => i.severity === "error" && i.message.includes("not available in Champions"),
      );
      expect(dexErrors, `${form} should be legal`).toHaveLength(0);
    }
  });

  it("names restricted forms as restricted", () => {
    const team = makeTeam();
    team[0] = makePokemon({ species: "Calyrex-Ice", item: "Choice Band" });
    team[1] = makePokemon({ species: "Kyogre", item: "Mystic Water" });
    const result = validateChampionsTeam(team);
    expect(result.legal).toBe(false);
    expect(result.issues.filter((i) => i.message.includes("not available"))).toHaveLength(2);
    expect(result.issues.some((i) => i.message.startsWith("Restricted Pokemon are banned") && i.message.endsWith("Calyrex-Ice, Kyogre"))).toBe(true);
  });

  it("Species Clause catches alternate forms of the same dex number (regression)", () => {
    // Rotom-Wash + Rotom-Heat share National Dex #479 — illegal together
    const team = makeTeam();
    team[0] = makePokemon({ species: "Rotom-Wash", item: "Sitrus Berry" });
    team[1] = makePokemon({ species: "Rotom-Heat", item: "Leftovers" });
    const result = validateChampionsTeam(team);
    expect(result.issues.some((i) => i.message.includes("Species Clause"))).toBe(true);
  });

  it("rejects EV totals over 510, the real game cap (regression: 512 passed)", () => {
    const team = makeTeam();
    team[0] = makePokemon({ evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 8 } }); // 512
    const result = validateChampionsTeam(team);
    expect(result.issues.some((i) => i.severity === "error" && i.message.includes("510"))).toBe(true);
  });
});

describe("validateChampionsTeam — Reg M-C", () => {
  const notAvailable = (r: ReturnType<typeof validateChampionsTeam>) =>
    r.issues.filter((i) => i.message.includes("not available")).map((i) => i.pokemon);

  it("accepts the new M-C species and Z Megas only in Reg M-C", () => {
    const team = [
      makePokemon({ species: "Incineroar", item: "Sitrus Berry" }),
      makePokemon({ species: "Rillaboom", item: "Miracle Seed" }),
      makePokemon({ species: "Garchomp-Mega-Z", item: "Garchompite Z" }),
      makePokemon({ species: "Indeedee-F", item: "Psychic Seed" }),
    ];

    expect(notAvailable(validateChampionsTeam(team, "Reg M-C"))).toEqual([]);
    expect(notAvailable(validateChampionsTeam(team, "Reg M-B"))).toEqual(
      expect.arrayContaining(["Rillaboom", "Garchomp-Mega-Z", "Indeedee-F"]),
    );
  });

  it("flags a later-reg Mega Stone held by an otherwise-legal species", () => {
    const team = [makePokemon({ species: "Garchomp", item: "Garchompite Z" })];
    expect(validateChampionsTeam(team, "Reg M-B").legal).toBe(false);
    expect(validateChampionsTeam(team, "Reg M-C").legal).toBe(true);
  });

  it("does not mistake a Z Mega Stone for a banned Z-Crystal", () => {
    const r = validateChampionsTeam([makePokemon({ species: "Lucario", item: "Lucarionite Z" })], "Reg M-C");
    expect(r.issues.some((i) => i.message.includes("Z-Crystal"))).toBe(false);
  });
});

describe("validateChampionsTeam — Reg M-D", () => {
  const notAvailable = (r: ReturnType<typeof validateChampionsTeam>) =>
    r.issues.filter((i) => i.message.includes("not available")).map((i) => i.pokemon);

  // The 24 newly legal Pokémon from the official "Regular Roster M-D" news,
  // with Tatsugiri in all three forms and Greninja as its Battle Bond form.
  const MD_ONLY_SPECIES = [
    "Grumpig", "Flygon", "Zangoose", "Seviper", "Kecleon", "Regirock", "Regice",
    "Registeel", "Latias", "Latios", "Porygon-Z", "Heatran", "Regigigas", "Cryogonal",
    "Cobalion", "Terrakion", "Virizion", "Greninja-Bond", "Regieleki", "Regidrago",
    "Grafaiai", "Flamigo", "Dondozo", "Tatsugiri", "Tatsugiri-Droopy", "Tatsugiri-Stretchy",
  ];

  it.each(MD_ONLY_SPECIES)("%s is legal in Reg M-D and not in Reg M-C", (species) => {
    const team = [makePokemon({ species, item: "Sitrus Berry" })];
    expect(notAvailable(validateChampionsTeam(team, "Reg M-D"))).toEqual([]);
    expect(notAvailable(validateChampionsTeam(team, "Reg M-C"))).toEqual([species]);
  });

  it.each([
    ["Latias-Mega", "Latiasite"],
    ["Latios-Mega", "Latiosite"],
    ["Heatran-Mega", "Heatranite"],
    ["Tatsugiri-Curly-Mega", "Tatsugirinite"],
    ["Tatsugiri-Droopy-Mega", "Tatsugirinite"],
    ["Tatsugiri-Stretchy-Mega", "Tatsugirinite"],
  ])("%s (%s) is legal only from Reg M-D", (species, item) => {
    const team = [makePokemon({ species, item })];
    expect(validateChampionsTeam(team, "Reg M-D").legal).toBe(true);
    expect(validateChampionsTeam(team, "Reg M-C").legal).toBe(false);
  });

  it("flags an M-D Mega Stone in an M-C report even on an M-C-legal holder", () => {
    // Greninja is M-A legal; a stray Heatranite is still a later-rotation stone.
    const team = [makePokemon({ species: "Greninja", item: "Heatranite" })];
    expect(validateChampionsTeam(team, "Reg M-C").issues.some((i) => i.message === "Heatranite is not legal in Reg M-C")).toBe(true);
    expect(validateChampionsTeam(team, "Reg M-D").issues.some((i) => i.message.includes("Heatranite"))).toBe(false);
  });

  it("keeps Greninja-Ash illegal in Reg M-D", () => {
    const team = [makePokemon({ species: "Greninja-Ash", item: "Sitrus Berry" })];
    expect(notAvailable(validateChampionsTeam(team, "Reg M-D"))).toEqual(["Greninja-Ash"]);
  });

  it("keeps an M-C team (new M-C species + Z Mega) legal in Reg M-D", () => {
    const team = [
      makePokemon({ species: "Incineroar", item: "Sitrus Berry" }),
      makePokemon({ species: "Rillaboom", item: "Miracle Seed" }),
      makePokemon({ species: "Garchomp-Mega-Z", item: "Garchompite Z" }),
      makePokemon({ species: "Indeedee-F", item: "Psychic Seed" }),
      makePokemon({ species: "Salamence", item: "Salamencite" }),
      makePokemon({ species: "Kangaskhan", item: "Kangaskhanite" }),
    ];
    expect(validateChampionsTeam(team, "Reg M-C").legal).toBe(true);
    expect(validateChampionsTeam(team, "Reg M-D").legal).toBe(true);
  });
});

describe("Champions roster boundaries", () => {
  it("checks the Battle Bond ability on ordinary Showdown Greninja pastes", () => {
    const team = [makePokemon({ species: "Greninja", ability: "Battle Bond" })];
    expect(validateChampionsTeam(team, "Reg M-C").legal).toBe(false);
    expect(validateChampionsTeam(team, "Reg M-D").legal).toBe(true);
  });

  it("accepts Assault Vest from M-D only", () => {
    const team = [makePokemon({ item: "Assault Vest" })];
    expect(validateChampionsTeam(team, "Reg M-C").legal).toBe(false);
    expect(validateChampionsTeam(team, "Reg M-D").legal).toBe(true);
  });

  it("checks explicit SP against the per-stat limit", () => {
    const mon = makePokemon({ explicitSp: true });
    mon.evs.hp = 33;
    expect(validateChampionsTeam([mon], "Reg M-D").issues.some(i => i.message.includes("32 SP"))).toBe(true);
  });
});
