/**
 * Sample teams for a first look at a report. They are examples, legal in the current regulation
 * (a test checks that), and not the team of a real player. The moves come from sets played in Reg M-D
 * tournaments; the SP spreads are plain examples. When the regulation changes, move a sample that is
 * no longer legal to `retired-sample-pastes.ts`: drafts can still hold it.
 */

export interface ChampionsSampleTeam {
  id: string;
  name: string;
  description: string;
  pokemon: [string, string, string, string, string, string];
  paste: string;
}

export const CHAMPIONS_SAMPLE_TEAMS: ChampionsSampleTeam[] = [
  {
    id: "sample-charizard-sun",
    name: "Mega Charizard Y Sun",
    description: "Mega Charizard Y sets the sun for Heat Wave and an instant Solar Beam, with Whimsicott for Tailwind.",
    pokemon: ["charizard", "whimsicott", "garchomp", "venusaur", "incineroar", "kingambit"],
    paste: `Charizard @ Charizardite Y
Ability: Blaze
Level: 50
SP: 2 HP / 32 SpA / 32 Spe
Modest Nature
- Heat Wave
- Solar Beam
- Weather Ball
- Protect

Whimsicott @ Fairy Feather
Ability: Prankster
Level: 50
SP: 32 HP / 2 Def / 32 Spe
Timid Nature
- Moonblast
- Tailwind
- Encore
- Protect

Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
SP: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Dragon Claw
- Stomping Tantrum
- Rock Slide
- Protect

Venusaur @ Focus Sash
Ability: Chlorophyll
Level: 50
SP: 2 HP / 32 SpA / 32 Spe
Modest Nature
- Leaf Storm
- Sludge Bomb
- Sleep Powder
- Protect

Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
SP: 32 HP / 14 Def / 20 SpD
Careful Nature
- Fake Out
- Flare Blitz
- Darkest Lariat
- Parting Shot

Kingambit @ Black Glasses
Ability: Defiant
Level: 50
SP: 32 HP / 32 Atk / 2 SpD
Adamant Nature
- Kowtow Cleave
- Sucker Punch
- Iron Head
- Protect`,
  },
  {
    id: "sample-pelipper-rain",
    name: "Pelipper Rain",
    description: "Pelipper's Drizzle powers Archaludon's Electro Shot and a fast Swift Swim Basculegion.",
    pokemon: ["pelipper", "archaludon", "basculegion", "salamence", "sneasler", "rillaboom"],
    paste: `Pelipper @ Damp Rock
Ability: Drizzle
Level: 50
SP: 32 HP / 32 Def / 2 SpD
Bold Nature
- Hurricane
- Weather Ball
- Tailwind
- Wide Guard

Archaludon @ Leftovers
Ability: Stamina
Level: 50
SP: 32 HP / 24 SpA / 10 SpD
Modest Nature
- Electro Shot
- Dragon Pulse
- Snarl
- Protect

Basculegion @ Choice Band
Ability: Swift Swim
Level: 50
SP: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Wave Crash
- Last Respects
- Aqua Jet
- Flip Turn

Salamence @ Salamencite
Ability: Intimidate
Level: 50
SP: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Hyper Voice
- Draco Meteor
- Tailwind
- Protect

Sneasler @ White Herb
Ability: Unburden
Level: 50
SP: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Close Combat
- Gunk Shot
- Fake Out
- Protect

Rillaboom @ Assault Vest
Ability: Grassy Surge
Level: 50
SP: 32 HP / 24 Atk / 10 SpD
Adamant Nature
- Wood Hammer
- Grassy Glide
- High Horsepower
- Fake Out`,
  },
  {
    id: "sample-kangaskhan-balance",
    name: "Mega Kangaskhan Balance",
    description: "Mega Kangaskhan hits twice with Parental Bond, while Incineroar and Sinistcha keep it healthy.",
    pokemon: ["kangaskhan", "incineroar", "sinistcha", "garchomp", "heatran", "regieleki"],
    paste: `Kangaskhan @ Kangaskhanite
Ability: Scrappy
Level: 50
SP: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Fake Out
- Double-Edge
- Hammer Arm
- Sucker Punch

Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
SP: 32 HP / 14 Def / 20 SpD
Careful Nature
- Fake Out
- Flare Blitz
- Throat Chop
- Parting Shot

Sinistcha @ Occa Berry
Ability: Hospitality
Level: 50
SP: 32 HP / 32 Def / 2 SpD
Bold Nature
- Matcha Gotcha
- Rage Powder
- Trick Room
- Protect

Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
SP: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Dragon Claw
- Stomping Tantrum
- Rock Slide
- Protect

Heatran @ Shuca Berry
Ability: Flash Fire
Level: 50
SP: 32 HP / 32 SpA / 2 SpD
Modest Nature
- Heat Wave
- Earth Power
- Flash Cannon
- Protect

Regieleki @ Focus Sash
Ability: Transistor
Level: 50
SP: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Thunderbolt
- Electroweb
- Volt Switch
- Protect`,
  },
];
