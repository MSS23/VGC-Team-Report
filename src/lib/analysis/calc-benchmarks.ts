import { parseShowdownPaste } from "@/lib/parser/showdown-parser";

/**
 * Example opponents of the damage calculator: common threats and walls that are legal in the current
 * Champions regulation. The spreads are examples in EVs, so classic formats can use them too;
 * Champions converts them to SP. `calc-benchmarks.test.ts` checks that they stay legal.
 */
export const CALC_BENCHMARKS = [
  "Incineroar @ Sitrus Berry\nAbility: Intimidate\nEVs: 252 HP / 4 Atk / 252 SpD\nCareful Nature\n- Flare Blitz\n- Knock Off\n- Fake Out",
  "Rillaboom @ Assault Vest\nAbility: Grassy Surge\nEVs: 252 HP / 252 Atk / 4 SpD\nAdamant Nature\n- Wood Hammer\n- Grassy Glide\n- High Horsepower",
  "Kingambit @ Life Orb\nAbility: Defiant\nEVs: 252 HP / 252 Atk / 4 Def\nAdamant Nature\n- Kowtow Cleave\n- Sucker Punch",
  "Latios @ Choice Specs\nAbility: Levitate\nEVs: 4 HP / 252 SpA / 252 Spe\nTimid Nature\n- Draco Meteor\n- Psychic\n- Ice Beam\n- Thunderbolt",
  "Heatran @ Shuca Berry\nAbility: Flash Fire\nEVs: 252 HP / 252 SpA / 4 SpD\nModest Nature\n- Heat Wave\n- Magma Storm\n- Earth Power",
  "Dondozo @ Leftovers\nAbility: Unaware\nEVs: 252 HP / 252 Def / 4 SpD\nImpish Nature\n- Wave Crash\n- Earthquake",
].map((paste) => parseShowdownPaste(paste).pokemon[0]);
