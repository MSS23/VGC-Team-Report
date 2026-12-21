"use client";

import { useState, useMemo } from "react";
import type { AnalyzedPokemon } from "@/lib/types/analysis";
import { PokemonSprite } from "./PokemonSprite";
import type { SpriteConfig } from "@/lib/types/sprites";
import { useTranslation } from "@/lib/i18n";
import { lookupPokemon } from "@/lib/data/pokemon";
import { getChampionsDex } from "@/lib/data/champions-dex";
import { isChampionsFormat } from "@/lib/data/tags";
import { calculateStat, calculateChampionsStat, convertToChampionsSp, calcBattleSpeed, hasSpeedDoublingAbility, compareTurnOrder } from "@/lib/analysis/stat-calculator";
import { MEGA_POKEMON_LIST } from "@/lib/data/mega-pokemon";
import { detectMegaFromItem } from "@/lib/utils/mega-detect";
import { resolveSpeedTierForm } from "@/lib/utils/speed-tier-form";
import { resolveMegaAbility } from "@/lib/utils/effective-typing";

/** Map from normalised base-form key (e.g. "kangaskhan") → Mega dataKeys */
const BASE_KEY_TO_MEGA_KEYS = new Map<string, string[]>();
for (const entry of MEGA_POKEMON_LIST) {
  const baseKey = entry.baseName.toLowerCase().replace(/\s+/g, "-");
  if (!BASE_KEY_TO_MEGA_KEYS.has(baseKey)) BASE_KEY_TO_MEGA_KEYS.set(baseKey, []);
  BASE_KEY_TO_MEGA_KEYS.get(baseKey)!.push(entry.dataKey);
}

interface SpeedTierChartProps {
  pokemon: AnalyzedPokemon[];
  speciesKeys: string[];
  getSpriteConfig?: (key: string) => SpriteConfig;
  isPresentationMode?: boolean;
  regulation?: string;
  megaStates?: Record<number, boolean>;
}

/** Common meta threats — standard VGC formats (Reg G/H etc.) */
const META_THREATS_DEFAULT = [
  "flutter-mane", "iron-bundle", "raging-bolt", "calyrex-shadow",
  "urshifu", "urshifu-rapid-strike", "tornadus", "landorus",
  "incineroar", "rillaboom", "amoonguss", "iron-hands",
  "chien-pao", "ogerpon", "kingambit", "archaludon",
  "pelipper", "torkoal", "porygon2", "dusclops",
] as const;

/** Champions meta threats — filtered per reg through getChampionsDex(). */
const META_THREATS_CHAMPIONS = [
  // Key Megas
  "kangaskhan-mega", "salamence-mega", "metagross-mega",
  "charizard-mega-y", "gengar-mega", "mawile-mega",
  "gardevoir-mega", "lucario-mega", "aerodactyl-mega",
  "alakazam-mega", "lopunny-mega", "tyranitar-mega",
  "garchomp-mega", "scizor-mega", "venusaur-mega",
  // Reg M-C additions (dex-filtered out of M-A/M-B reports)
  "garchomp-mega-z", "lucario-mega-z", "absol-mega-z", "baxcalibur-mega",
  "rillaboom", "cinderace", "indeedee-f",
  // Top base forms
  "incineroar", "kingambit", "archaludon", "dragonite",
  "tyranitar", "garchomp", "excadrill", "whimsicott",
  "torkoal", "pelipper", "milotic", "conkeldurr",
  "hydreigon", "volcarona", "snorlax", "clefable",
  "arcanine", "gyarados", "ninetales-alola", "rotom",
] as const;

type SpeedModifier = "tailwind" | "paralysis" | "icywind" | "plus1" | "plus2" | "speedability";
type ModifierSide = "yours" | "opponent";

const MODIFIER_CONFIG: Record<SpeedModifier, { label: string; icon: string; description: string }> = {
  tailwind: { label: "Tailwind", icon: "\u{1F4A8}", description: "\u00D72 speed" },
  paralysis: { label: "Paralysis", icon: "\u{26A1}", description: "\u00D70.5 speed" },
  icywind: { label: "Icy Wind", icon: "\u{2744}\u{FE0F}", description: "-1 stage" },
  plus1: { label: "+1", icon: "\u{2B06}\u{FE0F}", description: "+1 Speed stage (\u00D71.5)" },
  plus2: { label: "+2", icon: "\u{23EB}", description: "+2 Speed stages (\u00D72)" },
  speedability: { label: "Ability \u00D72", icon: "\u{1F327}\u{FE0F}", description: "Swift Swim / Chlorophyll / Sand Rush / Slush Rush / Unburden active (\u00D72, only Pokemon with that ability)" },
};

/** Modifiers that only make sense for your team (meta threats carry no ability). */
const YOURS_ONLY_MODIFIERS = new Set<SpeedModifier>(["speedability"]);

function calcSpeed(baseSpe: number, boostMultiplier: number, mod: Set<SpeedModifier>, ability?: string | null): number {
  const abilityDouble = mod.has("speedability") && hasSpeedDoublingAbility(ability);
  // Unburden only triggers once the held item is gone, so any item boost is gone too.
  const itemBoost = abilityDouble && ability?.trim().toLowerCase() === "unburden" ? 1 : boostMultiplier;
  return calcBattleSpeed(baseSpe, itemBoost, {
    stage: mod.has("plus2") ? 2 : mod.has("plus1") ? 1 : 0,
    icyWind: mod.has("icywind"),
    tailwind: mod.has("tailwind"),
    paralysis: mod.has("paralysis"),
    abilityDouble,
  });
}

/** Calculate max speed at level 50 for a given base stat (31 IV, 252 EV, +nature) */
function maxSpeed(baseSpe: number): number {
  return calculateStat("spe", baseSpe, 31, 252, 50, "Jolly");
}

/** Calculate min speed at level 50 (0 IV, 0 EV, -nature) */
function minSpeed(baseSpe: number): number {
  return calculateStat("spe", baseSpe, 0, 0, 50, "Brave");
}

/** Champions max speed: 31 IV always, 32 SP, +nature */
function championsMaxSpeed(baseSpe: number): number {
  return calculateChampionsStat("spe", baseSpe, 32, "Jolly");
}

/** Champions min speed: 31 IV always, 0 SP, -nature */
function championsMinSpeed(baseSpe: number): number {
  return calculateChampionsStat("spe", baseSpe, 0, "Brave");
}

/** Modifier toggle pill for a specific side */
function SideModifierToggle({
  side,
  label,
  color,
  modifiers,
  onToggle,
}: {
  side: ModifierSide;
  label: string;
  color: string;
  modifiers: Set<SpeedModifier>;
  onToggle: (side: ModifierSide, mod: SpeedModifier) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
        <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-text-tertiary">{label}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(Object.entries(MODIFIER_CONFIG) as [SpeedModifier, typeof MODIFIER_CONFIG[SpeedModifier]][])
          .filter(([key]) => side === "yours" || !YOURS_ONLY_MODIFIERS.has(key))
          .map(([key, cfg]) => {
          const active = modifiers.has(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onToggle(side, key)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 min-h-11 text-[10px] sm:text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                active
                  ? "bg-accent text-accent-foreground border-accent shadow-sm shadow-accent/20"
                  : "bg-surface-alt/50 text-text-secondary border-border hover:border-accent/30 hover:text-accent"
              }`}
              title={`${cfg.label} on ${label}: ${cfg.description}`}
            >
              <span className="text-xs sm:text-sm">{cfg.icon}</span>
              <span>{cfg.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SpeedTierChart({ pokemon, speciesKeys, getSpriteConfig, isPresentationMode, regulation, megaStates }: SpeedTierChartProps) {
  // Memoized: this runs ~40 lookupPokemon calls and must keep a stable array
  // identity, or the metaEntries memo below misses on every render and
  // rebuilds the whole meta-threat speed table.
  const META_THREATS = useMemo(() => {
    if (!isChampionsFormat(regulation)) return META_THREATS_DEFAULT;
    const championsDex = getChampionsDex(regulation);
    return META_THREATS_CHAMPIONS.filter(k => lookupPokemon(k) && championsDex.has(k));
  }, [regulation]);
  const { t } = useTranslation();
  const [yourModifiers, setYourModifiers] = useState<Set<SpeedModifier>>(new Set());
  const [opponentModifiers, setOpponentModifiers] = useState<Set<SpeedModifier>>(new Set());
  const [showMetaThreats, setShowMetaThreats] = useState(false);
  const [showMegaTiers, setShowMegaTiers] = useState(() => isChampionsFormat(regulation));
  const [trickRoom, setTrickRoom] = useState(false);

  const hasAnyModifiers = yourModifiers.size > 0 || opponentModifiers.size > 0 || trickRoom;

  const toggleModifier = (side: ModifierSide, mod: SpeedModifier) => {
    const setter = side === "yours" ? setYourModifiers : setOpponentModifiers;
    setter(prev => {
      const next = new Set(prev);
      if (next.has(mod)) next.delete(mod); else next.add(mod);
      // +1 and +2 are alternative stages, not additive toggles.
      if (mod === "plus1" && next.has("plus1")) next.delete("plus2");
      if (mod === "plus2" && next.has("plus2")) next.delete("plus1");
      return next;
    });
  };

  // Build your team entries
  const isChampions = isChampionsFormat(regulation);
  const teamEntries = useMemo(() => pokemon.map((mon, i) => {
    const form = resolveSpeedTierForm(mon, speciesKeys[i], megaStates?.[i] === true);
    // In Champions (Reg M-A), recompute Speed from the SP budget so the
    // tier matches the card display. calculatedStats uses the standard
    // EV formula and diverges from the SP formula when the paste carries
    // SP values in the EV line (sum 66, per-stat <=32).
    let baseSpe = mon.calculatedStats.spe;
    if (isChampions && form.data) {
      const sp = convertToChampionsSp(mon.parsed.evs, mon.parsed.explicitSp);
      baseSpe = calculateChampionsStat("spe", form.data.baseStats.spe, sp.spe, mon.parsed.nature);
    } else if (form.data) {
      baseSpe = calculateStat("spe", form.data.baseStats.spe, mon.parsed.ivs.spe, mon.parsed.evs.spe, mon.parsed.level, mon.parsed.nature);
    }
    const hasSpeedBoost = mon.itemBoost?.stat === "spe";
    const boostMultiplier = hasSpeedBoost ? mon.itemBoost!.multiplier : 1;

    let speedBoostLabel = "";
    if (hasSpeedBoost && mon.parsed.item) {
      const item = mon.parsed.item.toLowerCase();
      if (item === "choice scarf") speedBoostLabel = "Scarf";
      else if (item === "booster energy") speedBoostLabel = "Booster";
      else speedBoostLabel = mon.parsed.item;
    }

    return {
      species: form.species,
      speciesKey: form.speciesKey,
      baseSpe,
      boostMultiplier,
      hasSpeedBoost,
      speedBoostLabel,
      // When the card's Mega toggle is on, THIS row is the Mega form, so the
      // doubling check has to read the Mega's ability, not the pasted one.
      ability: form.isMega
        ? resolveMegaAbility(form.speciesKey, mon.parsed.ability)
        : mon.parsed.ability,
      isYours: true as const,
      isMega: form.isMega,
      baseSpeciesKey: form.baseSpeciesKey,
    };
  }), [pokemon, speciesKeys, isChampions, megaStates]);

  // Mega-form speed entries for team Pokemon that have a Mega Evolution.
  // EVs/SPs carry over to the Mega form, so Speed is recomputed using the
  // Mega's base stat with the same spread the player specified.
  const teamMegaEntries = useMemo(() => {
    // Mega forms are only legal in Champions regs. For any explicit
    // non-Champions regulation, never include Mega tier entries even if a stale toggle
    // state lingered from a prior regulation switch.
    if (!showMegaTiers) return [];
    if (regulation && !isChampionsFormat(regulation)) return [];
    return pokemon.flatMap((mon, i) => {
      // The selected form already has its own primary row; do not add a
      // duplicate overlay row for the same Mega.
      if (megaStates?.[i] === true) return [];
      const baseKey = speciesKeys[i];
      const megaKeys = BASE_KEY_TO_MEGA_KEYS.get(baseKey) ?? [];
      if (megaKeys.length === 0) return [];
      // Require an actual Mega Stone matching the species — without one,
      // Mega Evolution can't trigger and the Mega speed tier isn't reachable.
      const hasMegaStone = !!detectMegaFromItem(mon.parsed.item, mon.parsed.species);
      if (!hasMegaStone) return [];
      return megaKeys.flatMap((megaKey) => {
        const megaData = lookupPokemon(megaKey);
        if (!megaData) return [];
        let megaBaseSpe: number;
        if (isChampions && mon.data) {
          const sp = convertToChampionsSp(mon.parsed.evs, mon.parsed.explicitSp);
          megaBaseSpe = calculateChampionsStat("spe", megaData.baseStats.spe, sp.spe, mon.parsed.nature);
        } else {
          megaBaseSpe = calculateStat("spe", megaData.baseStats.spe, mon.parsed.ivs.spe, mon.parsed.evs.spe, 50, mon.parsed.nature);
        }
        return [{
          species: megaData.name,
          speciesKey: megaKey,
          baseSpe: megaBaseSpe,
          boostMultiplier: 1 as number,
          hasSpeedBoost: false,
          speedBoostLabel: "",
          // The paste names the BASE form's ability (Venusaur's Chlorophyll),
          // which the Mega cannot have (Mega Venusaur is Thick Fat) — and it
          // hides the Mega's own (Mega Swampert's Swift Swim). Resolve from
          // the Mega being rendered so this row's number matches its label.
          ability: resolveMegaAbility(megaKey, mon.parsed.ability),
          isYours: true as const,
          isMega: true as const,
          baseSpeciesKey: baseKey,
        }];
      });
    });
  }, [showMegaTiers, pokemon, speciesKeys, isChampions, regulation, megaStates]);

  // Build meta threat entries. We intentionally do NOT filter out Pokemon
  // already on the user's team — a player running a bulky/mid-speed variant
  // wants to compare it against the standard max-speed meta build of the
  // same species. Duplicates are visually disambiguated by a "META" badge
  // on the meta entry (see render below).
  const teamSpeciesSet = useMemo(() => {
    const set = new Set(pokemon.map(p => p.parsed.species.toLowerCase().replace(/\s+/g, "-")));
    // Also include Mega variant keys so isDuplicateOfTeam fires for meta entries
    // like "garchomp-mega" when the user has "garchomp" on their team.
    for (const key of Array.from(set)) {
      const megaKeys = BASE_KEY_TO_MEGA_KEYS.get(key);
      if (megaKeys) megaKeys.forEach(mk => set.add(mk));
    }
    return set;
  }, [pokemon]);
  const metaEntries = useMemo(() => {
    if (!showMetaThreats) return [];
    return META_THREATS
      .map(key => {
        const data = lookupPokemon(key);
        if (!data) return null;
        const base = data.baseStats.spe;
        const isMA = isChampionsFormat(regulation);
        return {
          species: data.name,
          speciesKey: key,
          baseSpe: isMA ? championsMaxSpeed(base) : maxSpeed(base),
          minSpe: isMA ? championsMinSpeed(base) : minSpeed(base),
          boostMultiplier: 1,
          hasSpeedBoost: false,
          speedBoostLabel: "",
          isYours: false as const,
          isDuplicateOfTeam: teamSpeciesSet.has(key),
        };
      })
      .filter(Boolean) as Array<{
        species: string; speciesKey: string; baseSpe: number; minSpe: number;
        boostMultiplier: number; hasSpeedBoost: boolean; speedBoostLabel: string;
        isYours: false; isDuplicateOfTeam: boolean;
      }>;
  }, [showMetaThreats, regulation, META_THREATS, teamSpeciesSet]);

  // Set of species keys that appear as meta threats — used to show a "Yours" badge
  // on the user's entry when a meta benchmark of the same species is also shown.
  const metaSpeciesSet = useMemo(
    () => new Set(metaEntries.map(e => e.speciesKey)),
    [metaEntries],
  );

  // Combine and apply per-side modifiers
  const allEntries = useMemo(() => {
    const combined = [
      ...teamEntries.map(e => {
        const baseSpeed = calcSpeed(e.baseSpe, e.boostMultiplier, yourModifiers, e.ability);
        // Also compute unmodified speed for delta display
        const unmodifiedSpeed = calcSpeed(e.baseSpe, e.boostMultiplier, new Set());
        return {
          ...e,
          displaySpeed: baseSpeed,
          unmodifiedSpeed,
          delta: baseSpeed - unmodifiedSpeed,
        };
      }),
      ...teamMegaEntries.map(e => {
        const baseSpeed = calcSpeed(e.baseSpe, 1, yourModifiers, e.ability);
        const unmodifiedSpeed = calcSpeed(e.baseSpe, 1, new Set());
        return {
          ...e,
          displaySpeed: baseSpeed,
          unmodifiedSpeed,
          delta: baseSpeed - unmodifiedSpeed,
          minSpe: undefined as number | undefined,
        };
      }),
      ...metaEntries.map(e => {
        const baseSpeed = calcSpeed(e.baseSpe, 1, opponentModifiers);
        const unmodifiedSpeed = calcSpeed(e.baseSpe, 1, new Set());
        return {
          ...e,
          isMega: false as const,
          baseSpeciesKey: undefined as string | undefined,
          displaySpeed: baseSpeed,
          unmodifiedSpeed,
          delta: baseSpeed - unmodifiedSpeed,
          minSpe: e.minSpe,
        };
      }),
    ];
    return combined.sort((a, b) => compareTurnOrder(a.displaySpeed, b.displaySpeed, trickRoom));
  }, [teamEntries, teamMegaEntries, metaEntries, yourModifiers, opponentModifiers, trickRoom]);

  // Under Trick Room the list is slowest-first, so the widest bar is no longer row 0.
  const maxDisplaySpeed = allEntries.reduce((m, e) => Math.max(m, e.displaySpeed), 0) || 200;

  // Compute position changes when modifiers are active
  const positionChanges = useMemo(() => {
    if (!hasAnyModifiers) return new Map<string, number>();

    // Build unmodified order
    const unmodified = [
      ...teamEntries.map(e => ({
        key: `${e.speciesKey}-yours`,
        speed: calcSpeed(e.baseSpe, e.boostMultiplier, new Set()),
      })),
      ...teamMegaEntries.map(e => ({
        key: `${e.speciesKey}-yours`,
        speed: calcSpeed(e.baseSpe, 1, new Set()),
      })),
      ...metaEntries.map(e => ({
        key: `${e.speciesKey}-opponent`,
        speed: calcSpeed(e.baseSpe, 1, new Set()),
      })),
      // Sort the baseline in the SAME turn-order frame as the displayed list.
      // Trick Room reverses turn order for everyone, so comparing a
      // fastest-first baseline against a slowest-first display made every row
      // report a position change when Trick Room alone was active. Keeping both
      // lists in one frame isolates what the speed modifiers actually did.
    ].sort((a, b) => compareTurnOrder(a.speed, b.speed, trickRoom));

    // Build modified order
    const modified = allEntries.map(e => ({
      key: `${e.speciesKey}-${e.isYours ? "yours" : "opponent"}`,
    }));

    const changes = new Map<string, number>();
    unmodified.forEach((entry, oldIdx) => {
      const newIdx = modified.findIndex(m => m.key === entry.key);
      if (newIdx !== -1 && newIdx !== oldIdx) {
        changes.set(entry.key, oldIdx - newIdx); // positive = moved up, negative = moved down
      }
    });
    return changes;
  }, [hasAnyModifiers, teamEntries, teamMegaEntries, metaEntries, allEntries, trickRoom]);

  // Group entries by their final displayed speed so we can mark every
  // member of a tie group, not just the second-and-later rows. The
  // previous "compare with prevSpeed" approach only flagged the bottom
  // half of a tie pair — making the user think the unmarked top row
  // wasn't tied with anything, then misreading the marked row as
  // "tied with whatever's directly above me" (which it usually wasn't).
  //
  // Only surface tie groups that contain at least one team Pokemon
  // (isYours). A speed tie between two meta-threat Pokemon the user
  // doesn't run is noise — they only care about races their own
  // Pokemon are part of. Meta entries in a relevant group are kept so
  // a team Pokemon's tooltip can list "tied with X" even when X is a
  // meta threat, and so the meta row also shows the TIE marker (the
  // user wants to see who they're racing).
  const speedTieGroups = useMemo(() => {
    const groups = new Map<number, { species: string[]; hasTeamMember: boolean }>();
    for (const e of allEntries) {
      const existing = groups.get(e.displaySpeed);
      if (existing) {
        existing.species.push(e.species);
        if (e.isYours) existing.hasTeamMember = true;
      } else {
        groups.set(e.displaySpeed, { species: [e.species], hasTeamMember: e.isYours });
      }
    }
    // Drop groups with no team member — those are meta-vs-meta ties (noise).
    const relevant = new Map<number, string[]>();
    for (const [speed, group] of groups) {
      if (group.hasTeamMember) relevant.set(speed, group.species);
    }
    return relevant;
  }, [allEntries]);

  // Build active modifier summary for each side
  const yourModSummary = Array.from(yourModifiers).map(m => MODIFIER_CONFIG[m].label).join(" + ");
  const oppModSummary = Array.from(opponentModifiers).map(m => MODIFIER_CONFIG[m].label).join(" + ");
  const fieldSummary = trickRoom ? "Trick Room (slowest first)" : "";

  // Which meta benchmark list is in play, derived from the report's regulation.
  // Champions formats (Reg M-A/M-B/M-C/M-D) pull META_THREATS_CHAMPIONS; everything else
  // uses the standard list. Surface this so the source is never a mystery.
  const metaSourceLabel = regulation
    ? `${regulation} meta`
    : isChampions ? "Champions meta" : "Standard meta";

  return (
    <div className="flex flex-col gap-6 sm:gap-8 animate-fade-in">
      <div>
        <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-text-primary presenting:text-3xl tracking-tight">
          {t.teamAnalysis}
        </h2>
        <p className="text-sm sm:text-base text-text-secondary mt-1 font-medium">
          {t.speedTiersAndCoverage}
        </p>
      </div>

      {/* Speed Tiers Section */}
      <div className="flex flex-col gap-3" data-walkthrough="speed-tiers">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-widest text-text-tertiary">
            {t.speedTiers}
          </h3>
        </div>

        {/* Per-side modifier controls */}
        <div className="bg-surface border border-border rounded-xl p-3 sm:p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <SideModifierToggle
              side="yours"
              label="Your team"
              color="var(--stat-spe)"
              modifiers={yourModifiers}
              onToggle={toggleModifier}
            />
            {showMetaThreats && (
              <SideModifierToggle
                side="opponent"
                label="Opponent"
                color="#64748b"
                modifiers={opponentModifiers}
                onToggle={toggleModifier}
              />
            )}
          </div>

          {/* Overlay toggles — Mega tiers and Meta Threats */}
          <div className="flex items-center gap-2 pt-1 border-t border-border-subtle flex-wrap">
            {/* Mega tiers toggle — only meaningful in the Champions format
                (Reg M-A) since other regulations don't allow Mega Evolution.
                Hidden entirely for any explicit non-M-A regulation. */}
            {(!regulation || isChampionsFormat(regulation)) && (
              <button
                type="button"
                onClick={() => setShowMegaTiers(!showMegaTiers)}
                title="Adds a separate purple Mega-speed row for each team member that has a matching Mega Stone equipped. A Mega that shares its base form's Speed shows the same number — that's expected, not a bug."
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-11 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                  showMegaTiers
                    ? "bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30"
                    : "bg-surface-alt/50 text-text-secondary border-border hover:border-purple-500/30 hover:text-purple-700 dark:hover:text-purple-400"
                }`}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 19V5" /><polyline points="5 12 12 5 19 12" />
                </svg>
                Mega Forms
              </button>
            )}
            <button
              type="button"
              onClick={() => setTrickRoom(!trickRoom)}
              aria-pressed={trickRoom}
              title="Trick Room: the slowest Pokemon moves first. Speed values stay the same; only the turn order flips."
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-11 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                trickRoom
                  ? "bg-accent text-accent-foreground border-accent shadow-sm shadow-accent/20"
                  : "bg-surface-alt/50 text-text-secondary border-border hover:border-accent/30 hover:text-accent"
              }`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M7 4v16" /><polyline points="3 16 7 20 11 16" /><path d="M17 20V4" /><polyline points="13 8 17 4 21 8" />
              </svg>
              Trick Room
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMetaThreats(!showMetaThreats);
                if (showMetaThreats) setOpponentModifiers(new Set());
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-11 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                showMetaThreats
                  ? "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30"
                  : "bg-surface-alt/50 text-text-secondary border-border hover:border-blue-500/30 hover:text-blue-700 dark:hover:text-blue-400"
              }`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
              </svg>
              Meta Threats
            </button>
            {/* Make the meta source explicit \u2014 the benchmark list auto-follows
                the report's regulation tag, which is otherwise invisible. */}
            {showMetaThreats && (
              <span
                className="text-[10px] sm:text-xs text-text-tertiary font-medium"
                title="Max-speed benchmarks for your report's regulation. The list auto-follows the report's regulation tag — Champions formats use the Champions meta for that reg, everything else uses the standard meta."
              >
                * {metaSourceLabel}
              </span>
            )}
            {hasAnyModifiers && (
              <span className="text-[10px] sm:text-xs text-accent font-medium ml-auto">
                {[yourModSummary && `You: ${yourModSummary}`, oppModSummary && `Opp: ${oppModSummary}`, fieldSummary]
                  .filter(Boolean)
                  .join(" \u00B7 ")}
              </span>
            )}
          </div>

          {/* Mega toggle feedback \u2014 explain the empty state instead of silently
              rendering nothing, and clarify what the toggle actually does. */}
          {showMegaTiers && (
            <p className="text-[10px] sm:text-xs text-text-tertiary leading-relaxed">
              {teamMegaEntries.length === 0 ? (
                Object.values(megaStates ?? {}).some(Boolean) ? (
                  "Your Mega is already shown in its Mega form above. Switch it back to its base form on its card to compare both speeds."
                ) : (
                <>
                  No Mega forms to show — a team member needs a matching Mega Stone equipped.
                  {regulation && !isChampionsFormat(regulation) && " Mega Evolution is only legal in Pokémon Champions (Reg M-A/M-B/M-C/M-D)."}
                </>
                )
              ) : (
                "Mega Forms adds a separate purple row for each eligible Mega. A Mega that shares its base form's Speed shows the same number \u2014 that's expected, not a bug."
              )}
            </p>
          )}
        </div>

        {/* Speed bars */}
        <div className="flex flex-col gap-2">
          {allEntries.map((entry) => {
            const sc = entry.isYours ? getSpriteConfig?.(entry.speciesKey) : undefined;
            const percent = Math.max(Math.min((entry.displaySpeed / maxDisplaySpeed) * 100, 100), 6);

            // Speed tie: this entry shares its exact final displaySpeed
            // with at least one other entry in the chart. Both halves of
            // the tie get the marker (not just the lower row), and the
            // partner species are surfaced in the tooltip so the user
            // can see who they actually tie with.
            const tieGroup = speedTieGroups.get(entry.displaySpeed) ?? [];
            const isTie = tieGroup.length >= 2;
            const tiePartners = isTie ? tieGroup.filter(s => s !== entry.species) : [];

            const entryKey = `${entry.speciesKey}-${entry.isYours ? "yours" : "opponent"}`;
            const posChange = positionChanges.get(entryKey) ?? 0;

            return (
              <div
                key={entryKey}
                className={`flex items-center gap-1.5 sm:gap-3 transition-all duration-300 ${!entry.isYours ? "opacity-70" : ""}`}
              >
                {/* Name column */}
                <div className="flex items-center gap-1.5 sm:gap-2 w-[6.5rem] sm:w-40 lg:w-48 flex-shrink-0 min-w-0">
                  <PokemonSprite
                    species={entry.species}
                    size={isPresentationMode ? 36 : 24}
                    className="sm:hidden flex-shrink-0"
                    animated={sc?.animated}
                    shiny={sc?.shiny}
                  />
                  <PokemonSprite
                    species={entry.species}
                    size={isPresentationMode ? 36 : 28}
                    className="hidden sm:block flex-shrink-0"
                    animated={sc?.animated}
                    shiny={sc?.shiny}
                  />
                  <span className={`text-xs sm:text-sm lg:text-base font-bold truncate ${
                    entry.isMega ? "text-purple-700 dark:text-purple-400" : entry.isYours ? "text-text-primary" : "text-text-tertiary"
                  }`}>
                    {entry.species}
                  </span>
                  {/* Mega-evolved speed entry for one of the user's team Pokemon. */}
                  {entry.isMega && (
                    <span
                      className="text-[8px] sm:text-[10px] font-extrabold text-purple-700 dark:text-purple-400 bg-purple-500/10 border border-purple-500/20 px-1 sm:px-1.5 py-0.5 rounded uppercase tracking-wider flex-shrink-0"
                      title={`Mega-evolved speed (same EV/SP spread as base form)${entry.ability ? ` \u00B7 ${entry.ability}` : ""}`}
                    >
                      Mega
                    </span>
                  )}
                  {/* Disambiguates a meta entry that shares species with one
                      of the user's Pokemon — e.g. their bulky Garchomp next
                      to the meta max-speed Garchomp. */}
                  {!entry.isYours && entry.isDuplicateOfTeam && (
                    <span
                      className="text-[8px] sm:text-[10px] font-extrabold text-blue-700 dark:text-blue-400 bg-blue-500/15 border border-blue-500/30 px-1 sm:px-1.5 py-0.5 rounded uppercase tracking-wider flex-shrink-0"
                      title="Standard meta variant (max speed benchmark)"
                    >
                      Meta
                    </span>
                  )}
                  {/* "Yours" badge — shown when a meta benchmark of the same species
                      is also visible, so users can tell which bar is their own spread. */}
                  {entry.isYours && !entry.isMega && showMetaThreats && metaSpeciesSet.has(entry.speciesKey) && (
                    <span
                      className="text-[8px] sm:text-[10px] font-extrabold px-1 sm:px-1.5 py-0.5 rounded uppercase tracking-wider flex-shrink-0"
                      style={{ color: "var(--stat-spe)", backgroundColor: "color-mix(in srgb, var(--stat-spe) 15%, transparent)", border: "1px solid color-mix(in srgb, var(--stat-spe) 30%, transparent)" }}
                      title="Your spread"
                    >
                      Yours
                    </span>
                  )}
                </div>

                {/* Bar column */}
                <div className="flex-1 flex items-center gap-2 min-w-0">
                  <div className="flex-1 h-7 sm:h-8 lg:h-10 bg-surface-alt rounded-lg overflow-hidden relative">
                    <div
                      className={`absolute inset-y-0 left-0 rounded-lg transition-all duration-300 ${
                        entry.hasSpeedBoost ? "bar-speed-boosted" : ""
                      }`}
                      style={{
                        width: `${percent}%`,
                        backgroundColor: entry.isMega
                          ? "#a855f7"
                          : entry.isYours
                            ? entry.hasSpeedBoost ? "#f59e0b" : "var(--stat-spe)"
                            : "#64748b",
                        opacity: entry.isMega ? 0.6 : entry.isYours ? (entry.hasSpeedBoost ? 0.8 : 0.7) : 0.4,
                      }}
                    />
                    {/* Speed tie indicator — shows on every entry that shares
                        its exact final speed with at least one other entry.
                        The badge sits on the opaque `bg-surface` token rather
                        than the old `bg-amber-500/10` wash: at 10% alpha the
                        Speed bar underneath showed through, so the label's
                        background was whichever bar it happened to land on —
                        1.85 : 1 at worst, the lowest contrast in the report.
                        Opaque makes it deterministic: amber-700 on #FFFFFF is
                        5.03 : 1 in light mode, amber-500 on #141428 is
                        8.48 : 1 in dark. (VGC-409) */}
                    {isTie && (
                      <div
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-amber-700 dark:text-amber-500 bg-surface px-1.5 py-0.5 rounded cursor-help"
                        title={tiePartners.length > 0 ? `Speed tie at ${entry.displaySpeed} with ${tiePartners.join(", ")}` : `Speed tie at ${entry.displaySpeed}`}
                        aria-label={tiePartners.length > 0 ? `Speed tie at ${entry.displaySpeed} with ${tiePartners.join(", ")}` : `Speed tie at ${entry.displaySpeed}`}
                      >
                        TIE
                      </div>
                    )}
                  </div>

                  {/* Speed value + delta + position change */}
                  <div className="w-20 sm:w-32 lg:w-36 flex-shrink-0 flex items-center justify-end gap-1 sm:gap-1.5">
                    <span className={`text-xs sm:text-sm lg:text-base font-[family-name:var(--font-mono)] font-extrabold tabular-nums ${
                      entry.isMega
                        ? "text-purple-700 dark:text-purple-400"
                        : entry.isYours
                          ? entry.hasSpeedBoost ? "text-amber-700 dark:text-amber-500" : "text-text-primary"
                          : "text-text-tertiary"
                    }`}>
                      {entry.displaySpeed}
                    </span>
                    {entry.isYours && !entry.isMega && entry.hasSpeedBoost && entry.speedBoostLabel && (
                      <span className="text-[10px] text-amber-700 dark:text-amber-500 font-semibold hidden sm:inline">
                        {entry.speedBoostLabel}
                      </span>
                    )}
                    {/* Delta from modifier */}
                    {entry.delta !== 0 && (
                      <span className={`text-[10px] sm:text-xs font-bold tabular-nums ${
                        entry.delta > 0 ? "text-emerald-700 dark:text-emerald-500" : "text-red-700 dark:text-red-400"
                      }`}>
                        {entry.delta > 0 ? "+" : ""}{entry.delta}
                      </span>
                    )}
                    {/* Position change indicator */}
                    {posChange !== 0 && (
                      <span className={`text-[10px] font-bold flex items-center gap-px ${
                        posChange > 0 ? "text-emerald-700 dark:text-emerald-500" : "text-red-700 dark:text-red-400"
                      }`} title={`Moved ${Math.abs(posChange)} position${Math.abs(posChange) > 1 ? "s" : ""} ${posChange > 0 ? "up" : "down"}`}>
                        {posChange > 0 ? (
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15" /></svg>
                        ) : (
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                        )}
                        <span className="hidden sm:inline">{Math.abs(posChange)}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs font-semibold text-text-tertiary">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded" style={{ backgroundColor: "var(--stat-spe)", opacity: 0.7 }} />
            Your team
          </span>
          {showMegaTiers && teamMegaEntries.length > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded" style={{ backgroundColor: "#a855f7", opacity: 0.6 }} />
              Mega-evolved speed
            </span>
          )}
          {teamEntries.some(e => e.hasSpeedBoost) && (
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-500/70 bar-speed-boosted" />
              {t.itemBoosted}
            </span>
          )}
          {showMetaThreats && (
            <span
              className="flex items-center gap-1.5"
              title="Max-speed benchmarks for your report's regulation. The list auto-follows the report's regulation tag."
            >
              <span className="w-3 h-3 rounded bg-slate-500/40" />
              Meta (max speed) · {metaSourceLabel}*
            </span>
          )}
        </div>

        {/* Meta source footnote — ties the asterisk above to the regulation. */}
        {showMetaThreats && (
          <p className="text-[10px] sm:text-xs text-text-tertiary leading-relaxed">
            * Max-speed benchmarks for your team&apos;s regulation — the meta list auto-follows the {regulation ?? "current"} tag.
          </p>
        )}
      </div>

    </div>
  );
}
