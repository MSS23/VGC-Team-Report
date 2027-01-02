/**
 * Every species name, with its forms after a slash (`raichu/alola`), and nothing
 * else, so code in the homepage's first-load JS can tell a species from a note in
 * brackets. The dex tables are too big for that. `species-names.test.ts` fails
 * when a species in them is missing here.
 */
const SPECIES_NAMES = new Set(
  `
  ababo abomasnow/mega abra absol/mega/mega-z accelgor aegislash/blade aerodactyl/mega aggron/mega aipom
  alakazam/mega
  alcremie/caramel-swirl/gmax/lemon-cream/matcha-cream/mint-cream/rainbow-swirl/ruby-cream/ruby-swirl/salted-cream
  alomomola altaria/mega amaura ambipom amoonguss ampharos/mega annihilape anorith appletun/gmax applin
  araquanid/totem arbok arboliva arcanine/hisui
  arceus/bug/dark/dragon/electric/fairy/fighting/fire/flying/ghost/grass/ground/ice/poison/psychic/rock/steel/water
  archaludon archen archeops arctibax arctovish arctozolt argalis arghonaut ariados armaldo armarouge aromatisse
  aron arrokuda articuno/galar astrolotl audino/mega aurorus aurumoth avalugg/hisui axew azelf azumarill azurill
  bagon baltoy banette/mega barbaracle/mega barboach barraskewda basculegion/f basculin/blue-striped/white-striped
  bastiodon baxcalibur/mega bayleef beartic beautifly beedrill/mega beheeyem beldum bellibolt bellossom bellsprout
  bergmite bewear bibarel bidoof binacle bisharp blacephalon blastoise/gmax/mega blaziken/mega blipbug blissey
  blitzle bloodmoon-ursaluna boldore boltund bombirdier bonsly bouffalant bounsweet braixen brambleghast bramblin
  brattler braviary/hisui breezi breloom brionne bronzong bronzor brute-bonnet bruxish budew buizel bulbasaur
  buneary bunnelby burmy/sandy/trash butterfree/gmax buzzwole cacnea cacturne caimanoe calyrex/ice/shadow
  camerupt/mega capsakid carbink caribolt carkol carnivine carracosta carvanha cascoon castform/rainy/snowy/sunny
  caterpie cawdet cawmodore celebi celesteela centiskorch/gmax ceruledge cetitan cetoddle chandelure/mega chansey
  charcadet charizard/gmax/mega-x/mega-y charjabug charmander charmeleon chatot cherrim/sunshine cherubi
  chesnaught/mega chespin chewtle chi-yu chien-pao chikorita chimchar chimecho/mega chinchou chingling chromera
  chuggalong chuggon cinccino cinderace/gmax clamperl clauncher clawitzer claydol clefable/mega clefairy cleffa
  clobbopus clodsire cloyster coalossal/gmax cobalion cofagrigus colossoil combee combusken comfey conkeldurr
  copperajah/gmax coribalis corphish corsola/galar corviknight/gmax corvisquire cosmoem cosmog cottonee
  crabominable/mega crabrawler cradily cramorant/gorging/gulping cranidos crawdaunt cresceidon cresselia croagunk
  crobat crocalor croconaw crucibelle/mega crustle cryogonal cubchoo cubone cufant cupra cursola cutiefly cyclizar
  cyclohm cyndaquil dachsbun darkrai/mega darmanitan/galar/galar-zen/zen dartrix darumaka/galar decidueye/hisui
  dedenne deerling/autumn/summer/winter deino delcatty delibird delphox/mega deoxys/attack/defense/speed dewgong
  dewott dewpider dhelmise dialga/origin diancie/mega diggersby diglett/alola dipplin ditto dodrio doduo dolliv
  dondozo donphan dorsoil dottler doublade dracovish dracozolt dragalge/mega dragapult draggalong dragonair
  dragonite/mega drakloak drampa/mega drapion dratini drednaw/gmax dreepy drifblim drifloon drilbur drizzile drowzee
  druddigon dubwool ducklett dudunsparce/three-segment dugtrio/alola dunsparce duohm duosion duraludon/gmax durant
  dusclops dusknoir duskull dustox dwebble eelektrik eelektross/mega eevee/gmax/starter eiscue/noice ekans eldegoss
  electabuzz electivire electrelk electrike electrode/hisui elekid elgyem embirch emboar/mega emolga empoleon
  enamorus/therian entei equilibra escavalier espathra espeon espurr eternatus/eternamax excadrill/mega exeggcute
  exeggutor/alola exploud falinks/mega farfetchd/galar farigiraf fawnifer fearow feebas fennekin feraligatr/mega
  ferroseed ferrothorn fezandipiti fidgit fidough finizen finneon flaaffy flabebe/blue/orange/white/yellow flamigo
  flapple/gmax flarelm flareon fletchinder fletchling flittle floatoy floatzel
  floette/blue/eternal/mega/orange/white/yellow floragato florges/blue/orange/white/yellow flutter-mane flygon
  fomantis foongus forretress fraxure frigibax frillish froakie frogadier froslass/mega frosmoth fuecoco
  furfrou/dandy/debutante/diamond/heart/kabuki/la-reine/matron/pharaoh/star furret gabite gallade/mega galvantula
  garbodor/gmax garchomp/mega/mega-z gardevoir/mega garganacl gastly gastrodon/east genesect/burn/chill/douse/shock
  gengar/gmax/mega geodude/alola gholdengo gible gigalith gimmighoul/roaming girafarig giratina/origin glaceon
  glalie/mega glameow glastrier gligar glimmet glimmora/mega gliscor gloom gogoat golbat goldeen golduck golem/alola
  golett golisopod/mega golurk/mega goodra/hisui goomy gorebyss gossifleur gothita gothitelle gothorita gouging-fire
  gourgeist/large/small/super grafaiai granbull grapploct graveler/alola great-tusk greavard greedent
  greninja/ash/bond/mega grimer/alola grimmsnarl/gmax grookey grotle groudon/primal grovyle growlithe/hisui grubbin
  grumpig gulpin gumshoos/totem gurdurr guzzlord gyarados/mega hakamo-o happiny hariyama hatenna hatterene/gmax
  hattrem haunter hawlucha/mega haxorus heatmor heatran/mega heliolisk helioptile hemogoblin heracross/mega herdier
  hippopotas hippowdon hitmonchan hitmonlee hitmontop ho-oh honchkrow honedge hoopa/unbound hoothoot hoppip horsea
  houndoom/mega houndour houndstone huntail hydrapple hydreigon hypno igglybuff illumise impidimp incineroar
  indeedee/f infernape inkay inteleon/gmax iron-boulder iron-bundle iron-crown iron-hands iron-jugulis iron-leaves
  iron-moth iron-thorns iron-treads iron-valiant ivysaur jangmo-o jellicent jigglypuff jirachi jolteon joltik jumbao
  jumpluff justyke jynx kabuto kabutops kadabra kakuna kangaskhan/mega karrablast kartana kecleon keldeo/resolute
  kerfluffle kilowattrel kingambit kingdra kingler/gmax kirlia kitsunoh klang klawf kleavor klefki klink klinklang
  koffing komala kommo-o/totem koraidon krabby kricketot kricketune krilowatt krokorok krookodile kubfu
  kyogre/primal kyurem/black/white lairon lampent landorus/therian lanturn lapras/gmax larvesta larvitar latias/mega
  latios/mega leafeon leavanny lechonk ledian ledyba lickilicky lickitung liepard lileep lilligant/hisui lillipup
  linoone/galar litleo litten litwick lokix lombre lopunny/mega lotad loudred lucario/mega/mega-z ludicolo lugia
  lumineon lunala lunatone lurantis/totem luvdisc luxio luxray lycanroc/dusk/midnight mabosstiff machamp/gmax
  machoke machop magby magcargo magearna/mega/original/original-mega magikarp magmar magmortar magnemite magneton
  magnezone makuhita malaconda malamar/mega mamoswine manaphy mandibuzz manectric/mega mankey mantine mantyke
  maractus mareanie mareep marill marowak/alola/alola-totem marshadow marshtomp maschiff masquerain maushold/four
  mawile/mega medicham/mega meditite meganium/mega melmetal/gmax meloetta/pirouette meltan meowscarada
  meowstic/f/f-mega/m-mega/mega meowth/alola/galar/gmax mesprit metagross/mega metang metapod mew
  mewtwo/mega-x/mega-y miasmaw miasmite mienfoo mienshao mightyena milcery milotic miltank mime-jr
  mimikyu/busted/busted-totem/totem minccino minior/blue/green/indigo/meteor/orange/violet/yellow minun miraidon
  misdreavus mismagius missingno mollux moltres/galar monferno monohm morelull morgrem morpeko/hangry mothim
  mr-mime/galar mr-rime mudbray mudkip mudsdale muk/alola mumbao munchlax munkidori munna murkrow musharna nacli
  naclstack naganadel natu naviathan necrozma/dawn-wings/dusk-mane/ultra necturine necturna nickit nidoking
  nidoqueen nidoran-f nidoran-m nidorina nidorino nihilego nincada ninetales/alola ninjask noctowl nohface noibat
  noivern nosepass numel nuzleaf nymble obstagoon octillery oddish
  ogerpon/cornerstone/cornerstone-tera/hearthflame/hearthflame-tera/teal-tera/wellspring/wellspring-tera
  oinkologne/f okidogi omanyte omastar onix oranguru orbeetle/gmax oricorio/pau/pom-pom/sensu orthworm oshawott
  overqwil pachirisu pajantom palafin/hero palkia/origin palossand palpitoad pancham pangoro panpour pansage pansear
  paras parasect passimian patrat pawmi pawmo pawmot pawniard pecharunt pelipper perrserker persian/alola petilil
  phanpy phantump pheromosa phione pichu/spiky-eared pidgeot/mega pidgeotto pidgey pidove pignite
  pikachu/alola/belle/cosplay/gmax/hoenn/kalos/libre/original/partner/phd/pop-star/rock-star/sinnoh/starter/unova/world
  pikipek piloswine pincurchin pineco pinsir/mega piplup plasmanta pluffle plusle poipole pokestar-black-belt/prop
  pokestar-black-door/prop pokestar-brycen-man/prop pokestar-f-00/prop pokestar-f-002/prop
  pokestar-giant/2/propo1/propo2 pokestar-humanoid/prop pokestar-monster/prop pokestar-mt/prop pokestar-mt2/prop
  pokestar-smeargle pokestar-spirit/prop pokestar-transport/prop pokestar-ufo/2/propu1/propu2
  pokestar-white-door/prop politoed poliwag poliwhirl poliwrath poltchageist/artisan polteageist/antique
  ponyta/galar poochyena popplio porygon/z porygon2 primarina primeape prinplup privatyke probopass protowatt
  psyduck pumpkaboo/large/small/super pupitar purrloin purugly pyroak pyroar/mega pyukumuku quagsire quaquaval
  quaxly quaxwell quilava quilladin qwilfish/hisui raboot rabsca raging-bolt raichu/alola/mega-x/mega-y raikou ralts
  ramnarok/radiant rampardos rapidash/galar raticate/alola/alola-totem rattata/alola rayquaza/mega rebble regice
  regidrago regieleki regigigas regirock registeel relicanth rellor remoraid reshiram reuniclus revavroom revenankh
  rhydon rhyhorn rhyperior ribombee/totem rillaboom/gmax riolu roaring-moon rockruff/dusk roggenrola rolycoly
  rookidee roselia roserade rotom/fan/frost/heat/mow/wash rowlet rufflet runerigus sableye/mega saharaja saharascal
  salamence/mega salandit salazzle/totem samurott/hisui sandaconda/gmax sandile sandshrew/alola sandslash/alola
  sandy-shocks sandygast sawk sawsbuck/autumn/summer/winter scatterbug scattervein sceptile/mega scizor/mega
  scolipede/mega scorbunny scovillain/mega scrafty/mega scraggy scratchet scream-tail scyther seadra seaking sealeo
  seedot seel seismitoad sentret serperior servine seviper sewaddle sharpedo/mega shaymin/sky shedinja shelgon
  shellder shellos/east shelmet shieldon shiftry shiinotic shinx shox shroodle shroomish shuckle shuppet sigilyph
  silcoon silicobra
  silvally/bug/dark/dragon/electric/fairy/fighting/fire/flying/ghost/grass/ground/ice/poison/psychic/rock/steel/water
  simipour simisage simisear sinistcha/masterpiece sinistea/antique sirfetchd sizzlipede skarmory/mega skeledirge
  skiddo skiploom skitty skorupi skrelp skuntank skwovet slaking slakoth sliggoo/hisui slither-wing
  slowbro/galar/mega slowking/galar slowpoke/galar slugma slurpuff smeargle smogecko smoguana smokomodo smoliv
  smoochum snaelstrom sneasel/hisui sneasler snivy snom snorlax/gmax snorunt snover snubbull snugglow sobble
  solgaleo solosis solotl solrock spearow spectrier spewpa spheal spidops spinarak spinda spiritomb spoink
  sprigatito spritzee squawkabilly/blue/white/yellow squirtle stakataka stantler staraptor/mega staravia starly
  starmie/mega staryu steelix/mega steenee stonjourner stoutland stratagem stufful stunfisk/galar stunky sudowoodo
  suicune sunflora sunkern surskit swablu swadloon swalot swampert/mega swanna swellow swinub swirlix swirlpool
  swoobat syclant syclar sylveon tactite tadbulb taillow talonflame tandemaus tangela tangrowth tapu-bulu tapu-fini
  tapu-koko tapu-lele tarountula tatsugiri/curly-mega/droopy/droopy-mega/stretchy/stretchy-mega
  tauros/paldea-aqua/paldea-blaze/paldea-combat teddiursa tentacool tentacruel tepig terapagos/stellar/terastal
  terrakion thievul throh thundurus/therian thwackey timburr ting-lu tinkatink tinkaton tinkatuff tirtouga toedscool
  toedscruel togedemaru/totem togekiss togepi togetic tomohawk torchic torkoal tornadus/therian torracat torterra
  totodile toucannon toxapex toxel toxicroak toxtricity/gmax/low-key/low-key-gmax tranquill trapinch treecko
  trevenant tropius trubbish trumbeak tsareena turtonator turtwig tympole tynamo type-null typhlosion/hisui
  tyranitar/mega tyrantrum tyrogue tyrunt umbreon unfezant
  unown/b/c/d/e/exclamation/f/g/h/i/j/k/l/m/n/o/p/q/question/r/s/t/u/v/w/x/y/z ursaluna/bloodmoon ursaring
  urshifu/gmax/rapid-strike/rapid-strike-gmax uxie vanillish vanillite vanilluxe vaporeon varoom veluza venipede
  venomicon/epilogue venomoth venonat venusaur/gmax/mega vespiquen vibrava victini victreebel/mega vigoroth
  vikavolt/totem vileplume virizion
  vivillon/archipelago/continental/elegant/fancy/garden/high-plains/icy-snow/jungle/marine/modern/monsoon/ocean/pokeball/polar/river/sandstorm/savanna/sun/tundra
  volbeat volcanion volcarona volkraken volkritter voltorb/hisui voodoll voodoom vullaby vulpix/alola wailmer
  wailord walking-wake walrein wartortle watchog wattrel weavile weedle weepinbell weezing/galar whimsicott
  whirlipede whiscash whismur wigglytuff wiglett wimpod wingull wishiwashi/school wo-chien wobbuffet woobat wooloo
  wooper/paldea wormadam/sandy/trash wugtrio wurmple wynaut wyrdeer xatu xerneas/neutral xurkitree yamask/galar
  yamper yanma yanmega yungoos yveltal zacian/crowned zamazenta/crowned zangoose zapdos/galar zarude/dada zebstrika
  zekrom zeraora/mega zigzagoon/galar zoroark/hisui zorua/hisui zubat zweilous zygarde/10/complete/mega
`.trim().split(/\s+/).flatMap((entry) => {
    const [species, ...forms] = entry.split("/");
    return [species, ...forms.map((form) => `${species}-${form}`)];
  }),
);

/** Every name that has a part starting with `word`: `rai` gives `raichu` and `raichu-alola`. */
export const speciesNamesWith = (word: string): string[] =>
  [...SPECIES_NAMES].filter((name) => `-${name}`.includes(`-${word.toLowerCase()}`));

/** True for a real species or form in any letter case, such as `Raichu-Alola`. */
export const isSpeciesName = (text: string): boolean =>
  SPECIES_NAMES.has(text.normalize("NFD").toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, ""));
