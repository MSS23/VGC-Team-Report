/**
 * Recent Reg M-D teams from tournaments, shown on Explore, the homepage and /champions.
 *
 * Every row is copied from a public source, linked on the card. These are not reports of our users:
 * never give them an author, views or likes, and never write them to the database. The sources are
 * open team sheets, which have no stat spread, so there is no field for one. Add a team only with a
 * placement that its source records.
 */

export interface TournamentEvent {
  name: string;
  /** ISO date of the (first) day. */
  date: string;
  /** False for events run by the community, not by Play! Pokémon or The Pokémon Company. */
  official: boolean;
  /** Only when the source publishes it. */
  players?: number;
  resultsUrl: string;
}

export interface TournamentSet {
  species: string;
  types: string[];
  item: string;
  ability: string;
  nature: string;
  moves: string[];
}

export interface TournamentTeam {
  event: TournamentEvent;
  placement: number;
  player: string;
  record: string;
  /** The team sheet itself. */
  teamUrl: string;
  sets: TournamentSet[];
}

const SINGAPORE: TournamentEvent = {
  name: "2027 Singapore Premier Ball League",
  date: "2026-12-12",
  official: true,
  resultsUrl: "https://victoryroad.pro/2027-singapore-pbl/",
};

const CHADWEEZY: TournamentEvent = {
  name: "Chadweezy95 VGC Reg M-D $300 USD Tournament",
  date: "2026-12-26",
  official: false,
  players: 109,
  resultsUrl: "https://play.limitlesstcg.com/tournament/6b0ce0d0ada8eea1c94d5d7d/standings",
};

const ALPENSEE: TournamentEvent = {
  name: "Alpensee Tour (Reg M-D) #89",
  date: "2026-12-23",
  official: false,
  players: 118,
  resultsUrl: "https://play.limitlesstcg.com/tournament/6afff40aada8eea1c94ce8cc/standings",
};

const SITRUS: TournamentEvent = {
  name: "Sitrus-Series x USPA 2027 #88",
  date: "2026-12-23",
  official: false,
  players: 92,
  resultsUrl: "https://play.limitlesstcg.com/tournament/6b1aa02e13afd1a674547dff/standings",
};

type Row = [species: string, types: string[], item: string, ability: string, nature: string, moves: string[]];

const sets = (rows: Row[]): TournamentSet[] =>
  rows.map(([species, types, item, ability, nature, moves]) => ({ species, types, item, ability, nature, moves }));

/** By event, then by placement. Third and fourth place of Singapore published no team sheet. */
export const TOURNAMENT_TEAMS: TournamentTeam[] = [
  {
    event: SINGAPORE,
    placement: 1,
    player: "Jude Lee",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/WKC2L7ah",
    sets: sets([
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "High Horsepower", "Fake Out", "Grassy Glide"]],
      ["Floette-Eternal", ["Fairy"], "Floettite", "Flower Veil", "Modest", ["Dazzling Gleam", "Draining Kiss", "Calm Mind", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "Focus Sash", "Poison Touch", "Jolly", ["Dire Claw", "Fake Out", "Coaching", "Close Combat"]],
      ["Incineroar", ["Fire", "Dark"], "Sitrus Berry", "Intimidate", "Sassy", ["Flare Blitz", "Fake Out", "Parting Shot", "Helping Hand"]],
      ["Kingambit", ["Dark", "Steel"], "Life Orb", "Defiant", "Adamant", ["Kowtow Cleave", "Swords Dance", "Sucker Punch", "Protect"]],
      ["Garchomp", ["Dragon", "Ground"], "Garchompite", "Rough Skin", "Adamant", ["Stomping Tantrum", "Scale Shot", "Protect", "Rock Slide"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 2,
    player: "Xi Xiangyu",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/wr00xFmT",
    sets: sets([
      ["Maushold", ["Normal"], "Chople Berry", "Friend Guard", "Impish", ["Follow Me", "Super Fang", "Helping Hand", "Protect"]],
      ["Floette-Eternal", ["Fairy"], "Floettite", "Flower Veil", "Modest", ["Moonblast", "Dazzling Gleam", "Light of Ruin", "Protect"]],
      ["Chandelure", ["Ghost", "Fire"], "Chandelurite", "Flash Fire", "Modest", ["Trick Room", "Protect", "Heat Wave", "Shadow Ball"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "Grassy Glide", "High Horsepower", "Fake Out"]],
      ["Basculegion", ["Water", "Ghost"], "Focus Sash", "Adaptability", "Adamant", ["Last Respects", "Liquidation", "Protect", "Aqua Jet"]],
      ["Kingambit", ["Dark", "Steel"], "Life Orb", "Defiant", "Adamant", ["Kowtow Cleave", "Protect", "Swords Dance", "Sucker Punch"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 5,
    player: "Maurizio D'Andrea",
    record: "Swiss 5-0",
    teamUrl: "https://www.vrpastes.com/jhMD5AIo",
    sets: sets([
      ["Dondozo", ["Water"], "Leftovers", "Unaware", "Jolly", ["Wave Crash", "Order Up", "Rock Slide", "Protect"]],
      ["Tatsugiri", ["Dragon", "Water"], "Haban Berry", "Commander", "Timid", ["Muddy Water", "Draco Meteor", "Protect", "Helping Hand"]],
      ["Gengar", ["Ghost", "Poison"], "Gengarite", "Cursed Body", "Modest", ["Perish Song", "Protect", "Shadow Ball", "Sludge Bomb"]],
      ["Incineroar", ["Fire", "Dark"], "Sitrus Berry", "Intimidate", "Relaxed", ["Flare Blitz", "Fake Out", "Parting Shot", "Protect"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "Grassy Glide", "Fake Out", "U-turn"]],
      ["Sneasler", ["Fighting", "Poison"], "Grassy Seed", "Unburden", "Adamant", ["Close Combat", "Gunk Shot", "Protect", "Rock Slide"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 6,
    player: "Tomoyuki Tanaka",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/AETtM1E1",
    sets: sets([
      ["Floette-Eternal", ["Fairy"], "Floettite", "Flower Veil", "Modest", ["Moonblast", "Dazzling Gleam", "Calm Mind", "Protect"]],
      ["Incineroar", ["Fire", "Dark"], "Sitrus Berry", "Intimidate", "Impish", ["Flare Blitz", "Snarl", "Parting Shot", "Fake Out"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "High Horsepower", "Grassy Glide", "Fake Out"]],
      ["Basculegion", ["Water", "Ghost"], "Life Orb", "Adaptability", "Adamant", ["Wave Crash", "Last Respects", "Aqua Jet", "Protect"]],
      ["Regieleki", ["Electric"], "Focus Sash", "Transistor", "Timid", ["Thunderbolt", "Electroweb", "Reflect", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Gunk Shot", "Close Combat", "Fake Out", "Protect"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 7,
    player: "Bennix Phua",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/W9Xa0Yi4",
    sets: sets([
      ["Baxcalibur", ["Dragon", "Ice"], "Baxcalibrite", "Thermal Exchange", "Adamant", ["Swords Dance", "Glaive Rush", "Ice Shard", "Protect"]],
      ["Regieleki", ["Electric"], "Focus Sash", "Transistor", "Modest", ["Thunderbolt", "Volt Switch", "Electroweb", "Protect"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Fake Out", "Grassy Glide", "Wood Hammer", "High Horsepower"]],
      ["Heatran", ["Fire", "Steel"], "Shuca Berry", "Flash Fire", "Modest", ["Heat Wave", "Flash Cannon", "Power Gem", "Protect"]],
      ["Basculegion", ["Water", "Ghost"], "Life Orb", "Adaptability", "Jolly", ["Wave Crash", "Last Respects", "Aqua Jet", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "Grassy Seed", "Unburden", "Adamant", ["Fake Out", "Close Combat", "Poison Jab", "Protect"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 8,
    player: "Chelsea Tan",
    record: "Swiss 3-2",
    teamUrl: "https://www.vrpastes.com/e0wofAUq",
    sets: sets([
      ["Raichu", ["Electric"], "Raichunite Y", "Lightning Rod", "Timid", ["Fake Out", "Zap Cannon", "Focus Blast", "Protect"]],
      ["Incineroar", ["Fire", "Dark"], "Sitrus Berry", "Intimidate", "Careful", ["Flare Blitz", "Fake Out", "Parting Shot", "Throat Chop"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Fake Out", "Grassy Glide", "Wood Hammer", "High Horsepower"]],
      ["Floette-Eternal", ["Fairy"], "Floettite", "Flower Veil", "Modest", ["Moonblast", "Dazzling Gleam", "Calm Mind", "Protect"]],
      ["Volcarona", ["Bug", "Fire"], "Leftovers", "Flame Body", "Modest", ["Flamethrower", "Struggle Bug", "Quiver Dance", "Protect"]],
      ["Basculegion", ["Water", "Ghost"], "Choice Scarf", "Adaptability", "Jolly", ["Wave Crash", "Last Respects", "Aqua Jet", "Flip Turn"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 9,
    player: "Marcus Koh",
    record: "Swiss 5-0",
    teamUrl: "https://www.vrpastes.com/HmxICugg",
    sets: sets([
      ["Dondozo", ["Water"], "Leftovers", "Unaware", "Adamant", ["Wave Crash", "Order Up", "Earthquake", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Fake Out", "Gunk Shot", "Close Combat", "Protect"]],
      ["Kingambit", ["Dark", "Steel"], "Focus Sash", "Defiant", "Adamant", ["Kowtow Cleave", "Iron Head", "Sucker Punch", "Protect"]],
      ["Tatsugiri", ["Dragon", "Water"], "Tatsugirinite", "Commander", "Timid", ["Muddy Water", "Draco Meteor", "Helping Hand", "Protect"]],
      ["Delphox", ["Fire", "Psychic"], "Delphoxite", "Blaze", "Timid", ["Heat Wave", "Psyshock", "Scorching Sands", "Protect"]],
      ["Dragapult", ["Dragon", "Ghost"], "Life Orb", "Clear Body", "Modest", ["Draco Meteor", "Shadow Ball", "Will-O-Wisp", "Protect"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 10,
    player: "Bay Wei Heng",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/sYU8okgq",
    sets: sets([
      ["Floette-Eternal", ["Fairy"], "Floettite", "Flower Veil", "Modest", ["Draining Kiss", "Dazzling Gleam", "Calm Mind", "Protect"]],
      ["Incineroar", ["Fire", "Dark"], "Sitrus Berry", "Intimidate", "Careful", ["Flare Blitz", "Parting Shot", "Fake Out", "Throat Chop"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "Grassy Glide", "High Horsepower", "Fake Out"]],
      ["Dragapult", ["Dragon", "Ghost"], "Choice Specs", "Clear Body", "Modest", ["Draco Meteor", "Shadow Ball", "U-turn", "Dragon Pulse"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Close Combat", "Dire Claw", "Fake Out", "Protect"]],
      ["Regieleki", ["Electric"], "Focus Sash", "Transistor", "Modest", ["Thunderbolt", "Electroweb", "Volt Switch", "Protect"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 11,
    player: "Tan Ying Kiat",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/ATtqncku",
    sets: sets([
      ["Tyranitar", ["Rock", "Dark"], "Tyranitarite", "Sand Stream", "Adamant", ["Rock Slide", "Knock Off", "High Horsepower", "Protect"]],
      ["Excadrill", ["Ground", "Steel"], "Life Orb", "Sand Rush", "Adamant", ["High Horsepower", "Iron Head", "Megahorn", "Protect"]],
      ["Sinistcha", ["Grass", "Ghost"], "Occa Berry", "Hospitality", "Calm", ["Matcha Gotcha", "Strength Sap", "Rage Powder", "Trick Room"]],
      ["Staraptor", ["Normal", "Flying"], "Staraptite", "Intimidate", "Jolly", ["Close Combat", "Brave Bird", "Tailwind", "Protect"]],
      ["Gholdengo", ["Steel", "Ghost"], "Spell Tag", "Good as Gold", "Modest", ["Shadow Ball", "Make It Rain", "Nasty Plot", "Protect"]],
      ["Milotic", ["Water"], "Rindo Berry", "Competitive", "Modest", ["Scald", "Ice Beam", "Haze", "Recover"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 12,
    player: "Tang Teck Meng",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/ewbuqcUu",
    sets: sets([
      ["Excadrill", ["Ground", "Steel"], "Focus Sash", "Sand Rush", "Adamant", ["High Horsepower", "Iron Head", "Rock Slide", "Protect"]],
      ["Tyranitar", ["Rock", "Dark"], "Tyranitarite", "Sand Stream", "Jolly", ["Rock Slide", "Knock Off", "Dragon Dance", "Protect"]],
      ["Salamence", ["Dragon", "Flying"], "Salamencite", "Intimidate", "Modest", ["Hyper Voice", "Draco Meteor", "Tailwind", "Protect"]],
      ["Heatran", ["Fire", "Steel"], "Shuca Berry", "Flash Fire", "Modest", ["Magma Storm", "Earth Power", "Heat Wave", "Protect"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Grassy Glide", "Fake Out", "Wood Hammer", "High Horsepower"]],
      ["Milotic", ["Water"], "Sitrus Berry", "Competitive", "Calm", ["Scald", "Ice Beam", "Haze", "Protect"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 13,
    player: "Andrew Yap",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/RlgJg1To",
    sets: sets([
      ["Whimsicott", ["Grass", "Fairy"], "Focus Sash", "Prankster", "Timid", ["Moonblast", "Tailwind", "Encore", "Protect"]],
      ["Charizard", ["Fire", "Flying"], "Charizardite Y", "Blaze", "Modest", ["Heat Wave", "Weather Ball", "Solar Beam", "Protect"]],
      ["Garchomp", ["Dragon", "Ground"], "Life Orb", "Rough Skin", "Jolly", ["Stomping Tantrum", "Dragon Claw", "Rock Slide", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "Psychic Seed", "Unburden", "Adamant", ["Dire Claw", "Close Combat", "Rock Tomb", "Protect"]],
      ["Gardevoir", ["Psychic", "Fairy"], "Gardevoirite", "Trace", "Modest", ["Hyper Voice", "Expanding Force", "Calm Mind", "Protect"]],
      ["Indeedee-F", ["Psychic", "Normal"], "Rocky Helmet", "Psychic Surge", "Sassy", ["Follow Me", "Psychic", "Helping Hand", "Protect"]],
    ]),
  },
  {
    event: SINGAPORE,
    placement: 14,
    player: "Suresh Bathmanathan",
    record: "Swiss 4-1",
    teamUrl: "https://www.vrpastes.com/GAZVrKI3",
    sets: sets([
      ["Raichu", ["Electric"], "Raichunite Y", "Lightning Rod", "Timid", ["Zap Cannon", "Focus Blast", "Fake Out", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Close Combat", "Fake Out", "Dire Claw", "Protect"]],
      ["Salamence", ["Dragon", "Flying"], "Salamencite", "Intimidate", "Timid", ["Protect", "Tailwind", "Draco Meteor", "Hyper Voice"]],
      ["Primarina", ["Water", "Fairy"], "Leftovers", "Liquid Voice", "Modest", ["Hyper Voice", "Moonblast", "Calm Mind", "Protect"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Grassy Glide", "Wood Hammer", "High Horsepower", "Fake Out"]],
      ["Heatran", ["Fire", "Steel"], "Shuca Berry", "Flash Fire", "Modest", ["Flash Cannon", "Heat Wave", "Protect", "Earth Power"]],
    ]),
  },
  {
    event: CHADWEEZY,
    placement: 1,
    player: "Magic_rana",
    record: "9-2",
    teamUrl: "https://play.limitlesstcg.com/tournament/6b0ce0d0ada8eea1c94d5d7d/player/magic_rana/teamlist",
    sets: sets([
      ["Sylveon", ["Fairy"], "Fairy Feather", "Pixilate", "Modest", ["Hyper Voice", "Yawn", "Quick Attack", "Protect"]],
      ["Kingambit", ["Dark", "Steel"], "Life Orb", "Defiant", "Adamant", ["Sucker Punch", "Kowtow Cleave", "Swords Dance", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Close Combat", "Fake Out", "Gunk Shot", "Protect"]],
      ["Salamence", ["Dragon", "Flying"], "Salamencite", "Intimidate", "Timid", ["Hyper Voice", "Draco Meteor", "Protect", "Tailwind"]],
      ["Raichu", ["Electric"], "Raichunite Y", "Lightning Rod", "Timid", ["Fake Out", "Zap Cannon", "Focus Blast", "Protect"]],
      ["Basculegion", ["Water", "Ghost"], "Focus Sash", "Adaptability", "Adamant", ["Liquidation", "Last Respects", "Aqua Jet", "Protect"]],
    ]),
  },
  {
    event: CHADWEEZY,
    placement: 2,
    player: "DarthGlacies",
    record: "9-2",
    teamUrl: "https://play.limitlesstcg.com/tournament/6b0ce0d0ada8eea1c94d5d7d/player/darthglacies/teamlist",
    sets: sets([
      ["Froslass", ["Ice", "Ghost"], "Froslassite", "Snow Warning", "Timid", ["Blizzard", "Shadow Ball", "Aurora Veil", "Protect"]],
      ["Whimsicott", ["Grass", "Fairy"], "Fairy Feather", "Prankster", "Timid", ["Moonblast", "Tailwind", "Encore", "Charm"]],
      ["Glimmora", ["Rock", "Poison"], "Focus Sash", "Toxic Debris", "Modest", ["Power Gem", "Earth Power", "Sludge Bomb", "Spiky Shield"]],
      ["Armarouge", ["Fire", "Psychic"], "Sitrus Berry", "Flash Fire", "Modest", ["Psyshock", "Armor Cannon", "Wide Guard", "Trick Room"]],
      ["Kingambit", ["Dark", "Steel"], "Life Orb", "Defiant", "Adamant", ["Kowtow Cleave", "Sucker Punch", "Iron Head", "Protect"]],
      ["Staraptor", ["Normal", "Flying"], "Staraptite", "Intimidate", "Jolly", ["Brave Bird", "Close Combat", "Roost", "Protect"]],
    ]),
  },
  {
    event: CHADWEEZY,
    placement: 3,
    player: "MichaelderBeste",
    record: "8-2",
    teamUrl: "https://play.limitlesstcg.com/tournament/6b0ce0d0ada8eea1c94d5d7d/player/michaelderbeste/teamlist",
    sets: sets([
      ["Salamence", ["Dragon", "Flying"], "Salamencite", "Intimidate", "Timid", ["Hyper Voice", "Draco Meteor", "Tailwind", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "Grassy Seed", "Unburden", "Adamant", ["Close Combat", "Gunk Shot", "Acrobatics", "Protect"]],
      ["Raichu", ["Electric"], "Raichunite Y", "Lightning Rod", "Timid", ["Zap Cannon", "Focus Blast", "Fake Out", "Protect"]],
      ["Arcanine-Hisui", ["Fire", "Rock"], "Focus Sash", "Rock Head", "Jolly", ["Flare Blitz", "Head Smash", "Extreme Speed", "Protect"]],
      ["Kingambit", ["Dark", "Steel"], "Life Orb", "Defiant", "Adamant", ["Kowtow Cleave", "Iron Head", "Sucker Punch", "Protect"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "Grassy Glide", "High Horsepower", "Fake Out"]],
    ]),
  },
  {
    event: ALPENSEE,
    placement: 1,
    player: "IdoLazer",
    record: "12-0",
    teamUrl: "https://play.limitlesstcg.com/tournament/6afff40aada8eea1c94ce8cc/player/idolazer/teamlist",
    sets: sets([
      ["Whimsicott", ["Grass", "Fairy"], "Focus Sash", "Prankster", "Timid", ["Protect", "Tailwind", "Moonblast", "Encore"]],
      ["Charizard", ["Fire", "Flying"], "Charizardite Y", "Blaze", "Modest", ["Protect", "Heat Wave", "Solar Beam", "Weather Ball"]],
      ["Garchomp", ["Dragon", "Ground"], "Life Orb", "Rough Skin", "Jolly", ["Protect", "Rock Slide", "Dragon Claw", "Stomping Tantrum"]],
      ["Floette-Eternal", ["Fairy"], "Floettite", "Flower Veil", "Modest", ["Protect", "Moonblast", "Dazzling Gleam", "Light of Ruin"]],
      ["Basculegion", ["Water", "Ghost"], "Choice Band", "Adaptability", "Jolly", ["Last Respects", "Wave Crash", "Aqua Jet", "Flip Turn"]],
      ["Kingambit", ["Dark", "Steel"], "Assault Vest", "Defiant", "Adamant", ["Kowtow Cleave", "Sucker Punch", "Iron Head", "Low Kick"]],
    ]),
  },
  {
    event: ALPENSEE,
    placement: 2,
    player: "Lait",
    record: "9-3",
    teamUrl: "https://play.limitlesstcg.com/tournament/6afff40aada8eea1c94ce8cc/player/lait/teamlist",
    sets: sets([
      ["Charizard", ["Fire", "Flying"], "Charizardite Y", "Blaze", "Modest", ["Heat Wave", "Solar Beam", "Scorching Sands", "Protect"]],
      ["Dragapult", ["Dragon", "Ghost"], "Choice Band", "Clear Body", "Adamant", ["Dragon Darts", "Dragon Claw", "Phantom Force", "U-turn"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Fake Out", "Close Combat", "Gunk Shot", "Protect"]],
      ["Basculegion", ["Water", "Ghost"], "Choice Scarf", "Swift Swim", "Jolly", ["Wave Crash", "Last Respects", "Aqua Jet", "Flip Turn"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Fake Out", "Wood Hammer", "Grassy Glide", "High Horsepower"]],
      ["Kingambit", ["Dark", "Steel"], "Black Glasses", "Defiant", "Adamant", ["Kowtow Cleave", "Sucker Punch", "Low Kick", "Protect"]],
    ]),
  },
  {
    event: ALPENSEE,
    placement: 3,
    player: "Thacrow",
    record: "8-3",
    teamUrl: "https://play.limitlesstcg.com/tournament/6afff40aada8eea1c94ce8cc/player/thacrow/teamlist",
    sets: sets([
      ["Volcarona", ["Bug", "Fire"], "Sitrus Berry", "Flame Body", "Timid", ["Fiery Dance", "Struggle Bug", "Rage Powder", "Quiver Dance"]],
      ["Salamence", ["Dragon", "Flying"], "Salamencite", "Intimidate", "Modest", ["Hyper Voice", "Draco Meteor", "Tailwind", "Protect"]],
      ["Kingambit", ["Dark", "Steel"], "Black Glasses", "Defiant", "Adamant", ["Kowtow Cleave", "Sucker Punch", "Swords Dance", "Protect"]],
      ["Basculegion", ["Water", "Ghost"], "Assault Vest", "Adaptability", "Adamant", ["Wave Crash", "Last Respects", "Aqua Jet", "Phantom Force"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Close Combat", "Gunk Shot", "Fake Out", "Protect"]],
      ["Regieleki", ["Electric"], "Focus Sash", "Transistor", "Modest", ["Electroweb", "Thunderbolt", "Volt Switch", "Protect"]],
    ]),
  },
  {
    event: SITRUS,
    placement: 1,
    player: "mir_merchant",
    record: "10-1",
    teamUrl: "https://play.limitlesstcg.com/tournament/6b1aa02e13afd1a674547dff/player/mir_merchant/teamlist",
    sets: sets([
      ["Regieleki", ["Electric"], "Focus Sash", "Transistor", "Timid", ["Volt Switch", "Thunderbolt", "Electroweb", "Protect"]],
      ["Sneasler", ["Fighting", "Poison"], "White Herb", "Unburden", "Adamant", ["Close Combat", "Gunk Shot", "Fake Out", "Protect"]],
      ["Kingambit", ["Dark", "Steel"], "Life Orb", "Defiant", "Adamant", ["Kowtow Cleave", "Sucker Punch", "Swords Dance", "Protect"]],
      ["Basculegion", ["Water", "Ghost"], "Choice Scarf", "Adaptability", "Jolly", ["Last Respects", "Wave Crash", "Aqua Jet", "Flip Turn"]],
      ["Rillaboom", ["Grass"], "Assault Vest", "Grassy Surge", "Adamant", ["Wood Hammer", "Grassy Glide", "High Horsepower", "Fake Out"]],
      ["Salamence", ["Dragon", "Flying"], "Salamencite", "Intimidate", "Modest", ["Hyper Voice", "Draco Meteor", "Flamethrower", "Protect"]],
    ]),
  },
  {
    event: SITRUS,
    placement: 2,
    player: "Wb_vg",
    record: "8-3",
    teamUrl: "https://play.limitlesstcg.com/tournament/6b1aa02e13afd1a674547dff/player/wb_vg/teamlist",
    sets: sets([
      ["Regieleki", ["Electric"], "Focus Sash", "Transistor", "Timid", ["Protect", "Electroweb", "Thunder", "Volt Switch"]],
      ["Pelipper", ["Water", "Flying"], "Damp Rock", "Drizzle", "Bold", ["Wide Guard", "Helping Hand", "Weather Ball", "Hurricane"]],
      ["Basculegion-F", ["Water", "Ghost"], "Choice Specs", "Swift Swim", "Modest", ["Hydro Pump", "Muddy Water", "Shadow Ball", "Ice Beam"]],
      ["Archaludon", ["Steel", "Dragon"], "Assault Vest", "Stamina", "Bold", ["Electro Shot", "Draco Meteor", "Snarl", "Flash Cannon"]],
      ["Golisopod", ["Bug", "Water"], "Golisopite", "Emergency Exit", "Adamant", ["Protect", "Leech Life", "Sucker Punch", "Iron Head"]],
      ["Grimmsnarl", ["Dark", "Fairy"], "Light Clay", "Prankster", "Careful", ["Spirit Break", "Reflect", "Light Screen", "Parting Shot"]],
    ]),
  },
  {
    event: SITRUS,
    placement: 3,
    player: "Mdharmon625",
    record: "8-2",
    teamUrl: "https://play.limitlesstcg.com/tournament/6b1aa02e13afd1a674547dff/player/mdharmon625/teamlist",
    sets: sets([
      ["Staraptor", ["Normal", "Flying"], "Staraptite", "Intimidate", "Jolly", ["Brave Bird", "Close Combat", "Roost", "Protect"]],
      ["Charizard", ["Fire", "Flying"], "Charizardite Y", "Blaze", "Modest", ["Heat Wave", "Weather Ball", "Solar Beam", "Protect"]],
      ["Glimmora", ["Rock", "Poison"], "Life Orb", "Toxic Debris", "Modest", ["Power Gem", "Sludge Bomb", "Earth Power", "Spiky Shield"]],
      ["Whimsicott", ["Grass", "Fairy"], "Focus Sash", "Prankster", "Timid", ["Moonblast", "Tailwind", "Protect", "Charm"]],
      ["Basculegion", ["Water", "Ghost"], "Choice Scarf", "Adaptability", "Jolly", ["Wave Crash", "Last Respects", "Aqua Jet", "Flip Turn"]],
      ["Garchomp", ["Dragon", "Ground"], "Assault Vest", "Rough Skin", "Adamant", ["Dragon Claw", "Stomping Tantrum", "Rock Slide", "Earthquake"]],
    ]),
  },
];

/** The team as a Showdown paste. It has no stat spread, like the source. */
export function tournamentPaste(team: TournamentTeam): string {
  return team.sets
    .map((set) => [
      `${set.species} @ ${set.item}`,
      `Ability: ${set.ability}`,
      `${set.nature} Nature`,
      ...set.moves.map((move) => `- ${move}`),
    ].join("\n"))
    .join("\n\n");
}
