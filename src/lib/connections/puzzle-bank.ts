import type { ConnectionsPuzzle } from "./types";

// The daily game picks a puzzle by its place in this list, so adding or removing
// one changes every day's puzzle. scripts/game-banks.test.ts checks each group
// against the card data: every word fits its own group and none of the others.
// On a 360 px phone a tile fits about ten letters side by side, so skip longer words.
export const CONNECTIONS_PUZZLES: ConnectionsPuzzle[] = [
  {
    id: 1,
    groups: [
      { name: "Classes", words: ["Brute", "Runeblade", "Pirate", "Warrior"], difficulty: 1 },
      { name: "Cards with Charge", words: ["Light the Way", "Spirit of War", "Cross the Line", "Beckoning Light"], difficulty: 2 },
      { name: "Guardian Weapons", words: ["Miller's Grindstone", "Sledge of Anvilheim", "Titan's Fist", "Anothos"], difficulty: 3 },
      { name: "Majestics from Tales of Aria", words: ["Channel Lake Frigid", "Awakening", "Light it Up", "Tear Asunder"], difficulty: 4 },
    ],
  },
  {
    id: 2,
    groups: [
      { name: "Elemental Heroes", words: ["Oldhim", "Briar", "Lexi", "Iyslander"], difficulty: 1 },
      { name: "Heroes in Outsiders", words: ["Arakni", "Uzuri", "Azalea", "Katsu"], difficulty: 2 },
      { name: "Arrows", words: ["Spire Sniping", "Searing Shot", "Frost Lock", "Falcon Wing"], difficulty: 3 },
      { name: "Names with 'Flame'", words: ["Phoenix Flame", "Spreading Flames", "Flameborn Retribution", "Extinguish the Flames"], difficulty: 4 },
    ],
  },
  {
    id: 3,
    groups: [
      { name: "Ranger Heroes", words: ["Marlynn", "Riptide", "Lexi", "Azalea"], difficulty: 1 },
      { name: "Cards with Transcend", words: ["Path Well Traveled", "Preserve Tradition", "Stir the Pot", "Pass Over"], difficulty: 2 },
      { name: "Illusionist Weapons", words: ["Aphrodias", "Reality Refractor", "Iris of Reality", "Luminaris"], difficulty: 3 },
      { name: "Legendaries from Uprising", words: ["Flamescale Furnace", "Tiger Stripe Shuko", "Ghostly Touch", "Coronet Peak"], difficulty: 4 },
    ],
  },
  {
    id: 4,
    groups: [
      { name: "Guardian Heroes", words: ["Jarl", "Victor Goldmane", "Lyath Goldmane", "Valda"], difficulty: 1 },
      { name: "Cards with Overpower", words: ["Pay Up", "War Machine", "Bull Bar", "Terminator Tank"], difficulty: 2 },
      { name: "Staves", words: ["Volzar, Meteor Storm", "Kraken's Aethervein", "Tiger Taming Khakkara", "Staff of Verdant Shoots"], difficulty: 3 },
      { name: "Legendaries from Tales of Aria", words: ["Spellbound Creepers", "Shock Charmers", "New Horizon", "Crown of Seeds"], difficulty: 4 },
    ],
  },
  {
    id: 5,
    groups: [
      { name: "Shadow Heroes", words: ["Vynnset", "Levia", "Malice", "Chane"], difficulty: 1 },
      { name: "Cards with Crank", words: ["Quantum Processor", "Autosave Script", "Hadron Collider", "Dissolving Shield"], difficulty: 2 },
      { name: "Assassin Equipment", words: ["Danger Digits", "Widow Back Abdomen", "Toxic Tips", "Blacktek Whisperers"], difficulty: 3 },
      { name: "Legendaries from Heavy Hitters", words: ["Apex Bonebreaker", "Grains of Bloodspill", "Balance of Justice", "Gauntlets of Iron Will"], difficulty: 4 },
    ],
  },
  {
    id: 6,
    groups: [
      { name: "Runeblade Heroes", words: ["Viserai", "Florian", "Aurora", "Briar"], difficulty: 1 },
      { name: "Cards with Opt", words: ["Cindering Foresight", "Talismanic Lens", "Gaze the Ages", "Whisper of the Oracle"], difficulty: 2 },
      { name: "Kassai Specializations", words: ["Hood of Red Sand", "Blood Follows Blade", "Raise an Army", "Blood on Her Hands"], difficulty: 3 },
      { name: "Legendaries from Tales of Aria", words: ["Heart of Ice", "Crown of Seeds", "Spellbound Creepers", "New Horizon"], difficulty: 4 },
    ],
  },
  {
    id: 7,
    groups: [
      { name: "Brute Heroes", words: ["Kayo", "Tuffnut", "Rhinar", "Levia"], difficulty: 1 },
      { name: "Cards with Ward", words: ["Diadem of Dreamstate", "Restless Coalescence", "Touch of Reality", "Truths Retold"], difficulty: 2 },
      { name: "Swords", words: ["Dawnblade", "Duskblade", "Rotwood Reaper", "Parry Blade"], difficulty: 3 },
      { name: "Majestics from Dynasty", words: ["Rok", "Cleave", "Bios Update", "Dead Eye"], difficulty: 4 },
    ],
  },
  {
    id: 8,
    groups: [
      { name: "Ninja Heroes", words: ["Cindra", "Ira", "Fai", "Zen"], difficulty: 1 },
      { name: "Cards with Dominate", words: ["Macho Grande", "Flashfreeze", "Crumble to Eternity", "Isolate"], difficulty: 2 },
      { name: "Warrior Attack Reactions", words: ["Beacon of Victory", "Chorus of Ironsong", "Glint the Quicksilver", "Twinning Blade"], difficulty: 3 },
      { name: "Names with 'Dust'", words: ["Dust Runner Outlaw", "Heavy Industry Ram Stop", "Corrosive Space Dust", "Stardust Spike"], difficulty: 4 },
    ],
  },
  {
    id: 9,
    groups: [
      { name: "Set Codes", words: ["ARC", "DTD", "SUP", "EVO"], difficulty: 1 },
      { name: "Cards with Beat Chest", words: ["Assault and Battery", "Rawhide Rumble", "Pound Town", "Bare Swing"], difficulty: 2 },
      { name: "Ninja Weapons", words: ["Searing Emberblade", "Zephyr Needle", "Edge of Autumn", "Harmonized Kodachi"], difficulty: 3 },
      { name: "Names with 'Dust'", words: ["Dustup", "Dust from the Red Desert", "Shattering Stardust", "Stardust Spike"], difficulty: 4 },
    ],
  },
  {
    id: 10,
    groups: [
      { name: "Pirate Heroes", words: ["Scurv", "Puffin", "Gravy Bones", "Marlynn"], difficulty: 1 },
      { name: "Cards with Heave", words: ["Thunder Quake", "Pulverize", "Rubble Raiser", "Smelting of the Old Ones"], difficulty: 2 },
      { name: "Viserai Specializations", words: ["Usurp the Shadow Throne", "Arknight Shard", "Sonata Fantasmia", "Arknight Ascendancy"], difficulty: 3 },
      { name: "Names with 'Heart'", words: ["Heart of Bladehold", "Golden Heart Plate", "Teklo Foundry Heart", "Hearty Block"], difficulty: 4 },
    ],
  },
  {
    id: 11,
    groups: [
      { name: "Tokens", words: ["Silver", "Frostbite", "Spectral Shield", "Bloodrot Pox"], difficulty: 1 },
      { name: "Cards with Intimidate", words: ["Massacre", "Alpha Rampage", "Chief Ruk'utan", "Barraging Beatdown"], difficulty: 2 },
      { name: "Victor Specializations", words: ["Golden Glare", "The Golden Son", "Visit Goldmane Estate", "Aurum Aegis"], difficulty: 3 },
      { name: "Majestics from Outsiders", words: ["Codex of Inertia", "Amplifying Arrow", "Codex of Bloodrot", "Give and Take"], difficulty: 4 },
    ],
  },
  {
    id: 12,
    groups: [
      { name: "Mechanologist Heroes", words: ["Data Doll", "Dash", "Teklovossen", "Maxx"], difficulty: 1 },
      { name: "Cards with High Tide", words: ["HMS Kraken", "HMS Barracuda", "Battalion Barque", "Swiftwater Sloop"], difficulty: 2 },
      { name: "Staves", words: ["Waning Moon", "Surgent Aethertide", "Aether Conduit", "Vox Necropolis"], difficulty: 3 },
      { name: "Fabled Cards", words: ["Mistcloak Gully", "Plague Hive", "Blood of the Dracai", "Great Library of Solana"], difficulty: 4 },
    ],
  },
  {
    id: 13,
    groups: [
      { name: "Booster Sets", words: ["Uprising", "Everfest", "High Seas", "Super Slam"], difficulty: 1 },
      { name: "Cards with Reprise", words: ["Biting Blade", "Singing Steelblade", "Stroke of Foresight", "Ironsong Response"], difficulty: 2 },
      { name: "Katsu Specializations", words: ["Mugenshi: RELEASE", "Retrace the Past", "Lord of Wind", "Visit the Floating Dojo"], difficulty: 3 },
      { name: "Majestics from Everfest", words: ["Dissolution Sphere", "Crown of Reflection", "Miraging Metamorph", "Cash Out"], difficulty: 4 },
    ],
  },
  {
    id: 14,
    groups: [
      { name: "Equipment Slots", words: ["Arms", "Legs", "Chest", "Head"], difficulty: 1 },
      { name: "Generic Instants", words: ["Sigil of Solace", "Arcane Compliance", "Calming Breeze", "Oasis Respite"], difficulty: 2 },
      { name: "Olympia Specializations", words: ["Prized Galea", "Visit the Golden Anvil", "Golden Galea", "Up the Ante"], difficulty: 3 },
      { name: "Names with 'Dragon'", words: ["Dragon Power", "Art of the Dragon: Fire", "Drop of Dragon Blood", "Snapdragon Scalers"], difficulty: 4 },
    ],
  },
  {
    id: 15,
    groups: [
      { name: "Wizard Heroes", words: ["Emperor", "Blaze", "Oscilio", "Kano"], difficulty: 1 },
      { name: "Cards with Boost", words: ["Crankshaft", "Zero to Sixty", "Expedite", "Throttle"], difficulty: 2 },
      { name: "Ninja Equipment", words: ["Blazen Yoroi", "Mask of Wizened Whiskers", "Breaking Scales", "Blood Scent"], difficulty: 3 },
      { name: "Names with 'Tome'", words: ["Tome of Imperial Flame", "Gorganian Tome", "Invoke Tomeltai", "Tomeltai"], difficulty: 4 },
    ],
  },
  {
    id: 16,
    groups: [
      { name: "Talents", words: ["Lightning", "Royal", "Elemental", "Mystic"], difficulty: 1 },
      { name: "Pro Tour Cities", words: ["Baltimore", "Yokohama", "Los Angeles", "London"], difficulty: 2 },
      { name: "Traps", words: ["Collapsing Trap", "Rockslide Trap", "Chain Reaction", "Lair of the Spider"], difficulty: 3 },
      { name: "Names with 'Sand'", words: ["Fleet Foot Sandals", "Sand Sketched Plan", "Sash of Sandikai", "Storm of Sandikai"], difficulty: 4 },
    ],
  },
  {
    id: 17,
    groups: [
      { name: "Zones", words: ["Graveyard", "Arsenal", "Hand", "Pitch"], difficulty: 1 },
      { name: "Cards with Combo", words: ["Mauling Qi", "Break Tide", "Flood of Force", "Fluster Fist"], difficulty: 2 },
      { name: "Axes", words: ["Merciless Battleaxe", "Ravenous Meataxe", "Hatchet of Body", "Decimator Great Axe"], difficulty: 3 },
      { name: "Majestics from Tales of Aria", words: ["Blink", "Channel Mount Heroic", "Ice Storm", "Blizzard"], difficulty: 4 },
    ],
  },
  {
    id: 18,
    groups: [
      { name: "Tokens", words: ["Agility", "Inertia", "Seismic Surge", "Runechant"], difficulty: 1 },
      { name: "Cards with Fusion", words: ["Flicker Wisp", "Exposed to the Elements", "Strength of Sequoia", "Fulminate"], difficulty: 2 },
      { name: "Swords", words: ["Rosetta Thorn", "Seven Sin Nebula", "Galaxxi Black", "Reaping Blade"], difficulty: 3 },
      { name: "Majestics from Heavy Hitters", words: ["Tenacity", "Blade Flurry", "Boast", "Cast Bones"], difficulty: 4 },
    ],
  },
  {
    id: 19,
    groups: [
      { name: "Warrior Heroes", words: ["Kassai", "Olympia", "Hala", "Fang"], difficulty: 1 },
      { name: "Cards with Spectra", words: ["Passing Mirage", "Arc Light Sentinel", "Pierce Reality", "Shimmers of Silver"], difficulty: 2 },
      { name: "Fabled Gems", words: ["Soul of Existence", "Voltaris", "Authority of Ataya", "Will of Arcana"], difficulty: 3 },
      { name: "Names with 'Star'", words: ["Star Struck", "Plutonic Starplate", "Starting Stake", "Starworld Warning"], difficulty: 4 },
    ],
  },
  {
    id: 20,
    groups: [
      { name: "Formats", words: ["Living Legend", "Sealed", "Classic Constructed", "Silver Age"], difficulty: 1 },
      { name: "Cards with Combo", words: ["Dishonor", "Whelming Gustwave", "Enact Vengeance", "Blackout Kick"], difficulty: 2 },
      { name: "Illusionist Equipment", words: ["Silken Form", "Dream Weavers", "Empyrean Rapture", "Calming Gesture"], difficulty: 3 },
      { name: "Names with 'Iron'", words: ["Ironrot Legs", "Ironfist Revelation", "Aether Ironweave", "Ironsong Pride"], difficulty: 4 },
    ],
  },
  {
    id: 21,
    groups: [
      { name: "Formats", words: ["Draft", "Commoner", "Blitz", "Living Legend"], difficulty: 1 },
      { name: "Heroes in Heavy Hitters", words: ["Betsy", "Olympia", "Rhinar", "Victor Goldmane"], difficulty: 2 },
      { name: "Riptide Specializations", words: ["Spike Pit Trap", "Driftwood Quiver", "Take the Bait", "Buzzsaw Trap"], difficulty: 3 },
      { name: "Names with 'Light'", words: ["Lightning Greaves", "Chain Lightning", "Weave Lightning", "Entwine Lightning"], difficulty: 4 },
    ],
  },
  {
    id: 22,
    groups: [
      { name: "Rarities", words: ["Majestic", "Common", "Rare", "Super Rare"], difficulty: 1 },
      { name: "Dragon Allies", words: ["Nekria", "Vynserakai", "Themai", "Ouvia"], difficulty: 2 },
      { name: "Ninja Attack Reactions", words: ["Throw Dagger", "Knives Out", "Legacy of Ikaru", "Combustion Point"], difficulty: 3 },
      { name: "Names with 'Star'", words: ["Glide Through Starlight", "Starting Point", "Stun Star", "Written in the Stars"], difficulty: 4 },
    ],
  },
  {
    id: 23,
    groups: [
      { name: "Draconic Heroes", words: ["Dromai", "Fai", "Emperor", "Fang"], difficulty: 1 },
      { name: "Heroes in Super Slam", words: ["Pleiades", "Lyath Goldmane", "Tuffnut", "Kayo"], difficulty: 2 },
      { name: "Assassin Equipment", words: ["Mask of Deceit", "Phial of Calamity", "Redback Shroud", "Mask of Perdition"], difficulty: 3 },
      { name: "Names with 'Death'", words: ["Feign Death", "Deathly Delight", "Frozen to Death", "Death Dealer"], difficulty: 4 },
    ],
  },
  {
    id: 24,
    groups: [
      { name: "Booster Sets", words: ["Outsiders", "Heavy Hitters", "Monarch", "Bright Lights"], difficulty: 1 },
      { name: "World Championship Cities", words: ["Osaka", "Barcelona", "Philadelphia", "Paris"], difficulty: 2 },
      { name: "Ninja Equipment", words: ["Mask of Momentum", "Pouncing Paws", "Flick Knives", "Iris of the Blossom"], difficulty: 3 },
      { name: "Majestics from Monarch", words: ["Celestial Cataclysm", "Soul Shield", "Deep Rooted Evil", "Dread Scythe"], difficulty: 4 },
    ],
  },
  {
    id: 25,
    groups: [
      { name: "Runeblade Heroes", words: ["Aurora", "Florian", "Viserai", "Vynnset"], difficulty: 1 },
      { name: "Cards with Heave", words: ["Overswing", "Blinding of the Old Ones", "Smelting of the Old Ones", "Rubble Raiser"], difficulty: 2 },
      { name: "Brute Weapons", words: ["Rugged Roller", "Hell Hammer", "Mini Meataxe", "Mandible Claw"], difficulty: 3 },
      { name: "Names with 'Moon'", words: ["Moon Chakra", "Moonshot", "Funeral Moon", "Emissary of Moon"], difficulty: 4 },
    ],
  },
  {
    id: 26,
    groups: [
      { name: "Illusionist Heroes", words: ["Zyggy", "Enigma", "Prism", "Dromai"], difficulty: 1 },
      { name: "Cards with Reprise", words: ["Out for Blood", "Unified Decree", "Rout", "Overpower"], difficulty: 2 },
      { name: "Runeblade Equipment", words: ["Dyadic Carapace", "Helm of the Arknight", "Amethyst Tiara", "Grimoire of Fellingsong"], difficulty: 3 },
      { name: "Names with 'Wind'", words: ["Wind Cutter", "Winds of Eternity", "Tome of Aetherwind", "First Tenet of Chi: Wind"], difficulty: 4 },
    ],
  },
  {
    id: 27,
    groups: [
      { name: "Ninja Heroes", words: ["Benji", "Katsu", "Cindra", "Ira"], difficulty: 1 },
      { name: "Cards with Wager", words: ["Bluff Catcher", "Big Slick", "Wage Vigor", "Rake Back"], difficulty: 2 },
      { name: "Ranger Equipment", words: ["Perch Grapplers", "Wayfinder's Crest", "Enchanted Quiver", "Honing Hood"], difficulty: 3 },
      { name: "Names with 'Tome'", words: ["Tome of Fyendal", "Invoke Tomeltai", "Gorganian Tome", "Tomeltai"], difficulty: 4 },
    ],
  },
  {
    id: 28,
    groups: [
      { name: "Talents", words: ["Light", "Draconic", "Chaos", "Ice"], difficulty: 1 },
      { name: "Heroes in Crucible of War", words: ["Dorinthea", "Bravo", "Data Doll", "Benji"], difficulty: 2 },
      { name: "Bows", words: ["Farflight Longbow", "Redspine Manta", "Red Liner", "Barbed Castaway"], difficulty: 3 },
      { name: "Names with 'Sand'", words: ["Sand Cover", "Skittering Sands", "Quickening Sand", "Hood of Red Sand"], difficulty: 4 },
    ],
  },
  {
    id: 29,
    groups: [
      { name: "Pirate Heroes", words: ["Puffin", "Scurv", "Gravy Bones", "Marlynn"], difficulty: 1 },
      { name: "Heroes in Crucible of War", words: ["Kano", "Dorinthea", "Dash", "Kassai"], difficulty: 2 },
      { name: "Ninja Attack Reactions", words: ["Concealed Blade", "Short and Sharp", "Rapid Reflex", "Throw Dagger"], difficulty: 3 },
      { name: "Legendaries from Welcome to Rathe", words: ["Tectonic Plating", "Braveforge Bracers", "Fyendal's Spring Tunic", "Scabskin Leathers"], difficulty: 4 },
    ],
  },
  {
    id: 30,
    groups: [
      { name: "Wizard Heroes", words: ["Verdance", "Iyslander", "Blaze", "Oscilio"], difficulty: 1 },
      { name: "Cards with Suspense", words: ["Who Blinks First?", "Act of Glory", "Turn Heads", "Tension in the Air"], difficulty: 2 },
      { name: "Mechanologist Weapons", words: ["Hanabi Blaster", "Bank Breaker", "Banksy", "Cogwerx Blunderbuss"], difficulty: 3 },
      { name: "Legendaries from Welcome to Rathe", words: ["Tectonic Plating", "Braveforge Bracers", "Mask of Momentum", "Fyendal's Spring Tunic"], difficulty: 4 },
    ],
  },
  {
    id: 31,
    groups: [
      { name: "Classes", words: ["Ranger", "Ninja", "Wizard", "Illusionist"], difficulty: 1 },
      { name: "Cards with Spellvoid", words: ["Spell Fray Cloak", "Halo of Lumina Light", "Spell Fray Tiara", "Arcanite Fortress"], difficulty: 2 },
      { name: "Rhinar Specializations", words: ["Show No Mercy", "Alpha Instinct", "Monstrous Veil", "Sand Sketched Plan"], difficulty: 3 },
      { name: "Legendaries from Arcane Rising", words: ["Skullbone Crosswrap", "Storm Striders", "Grasp of the Arknight", "Arcanite Skullcap"], difficulty: 4 },
    ],
  },
  {
    id: 32,
    groups: [
      { name: "Assassin Heroes", words: ["Nuu", "Dr. Mortimer", "Uzuri", "Arakni"], difficulty: 1 },
      { name: "Cards with Rupture", words: ["Breaking Point", "Red Hot", "Searing Touch", "Lava Burst"], difficulty: 2 },
      { name: "Ninja Weapons", words: ["Kunai of Retribution", "Searing Emberblade", "Harmonized Kodachi", "Tiger Taming Khakkara"], difficulty: 3 },
      { name: "Majestics from Uprising", words: ["Freezing Point", "Encase", "Erase Face", "Dracona Optimai"], difficulty: 4 },
    ],
  },
  {
    id: 33,
    groups: [
      { name: "Mechanologist Heroes", words: ["Maxx", "Teklovossen", "Data Doll", "Puffin"], difficulty: 1 },
      { name: "Cards with Galvanize", words: ["Infuse Alloy", "Cognition Field", "Torque Tuned", "Soup Up"], difficulty: 2 },
      { name: "Wizard Equipment", words: ["Spellfire Cloak", "Third Eye of the Sphinx", "Aetherstorm Wellingtons", "Alluvion Constellas"], difficulty: 3 },
      { name: "Names with 'Death'", words: ["Deathly Duet", "Deathmatch Arena", "Shaden Death Hydra", "Death's Door Knocker"], difficulty: 4 },
    ],
  },
  {
    id: 34,
    groups: [
      { name: "Set Codes", words: ["HNT", "SEA", "MON", "OUT"], difficulty: 1 },
      { name: "Cards with Crank", words: ["Grinding Gears", "Backup Protocol: RED", "Cerebellum Processor", "MHz Script"], difficulty: 2 },
      { name: "Wizard Weapons", words: ["Seerstone", "Staff of Verdant Shoots", "Kraken's Aethervein", "Aether Conduit"], difficulty: 3 },
      { name: "Names with 'Blade'", words: ["Nebula Blade", "Courage of Bladehold", "Steelblade Shunt", "Blade Beckoner Gauntlets"], difficulty: 4 },
    ],
  },
  {
    id: 35,
    groups: [
      { name: "Illusionist Heroes", words: ["Prism", "Zyggy", "Enigma", "Dromai"], difficulty: 1 },
      { name: "Generic Attack Reactions", words: ["Thrust", "Razor Reflex", "Exposed", "Lunging Press"], difficulty: 2 },
      { name: "Warrior Equipment", words: ["Vigor Girth", "Fortitude of Anvilheim", "Warpath of Winged Grace", "Ironsong Versus"], difficulty: 3 },
      { name: "Names with 'Bone'", words: ["Bone Head Barrier", "Restless Bones", "Boneseer Skullcap", "Chill to the Bone"], difficulty: 4 },
    ],
  },
  {
    id: 36,
    groups: [
      { name: "Shadow Heroes", words: ["Malice", "Chane", "Levia", "Vynnset"], difficulty: 1 },
      { name: "Heroes in High Seas", words: ["Gravy Bones", "Scurv", "Puffin", "Marlynn"], difficulty: 2 },
      { name: "Guardian Equipment", words: ["Crater Fist", "Helm of Isen's Peak", "Gauntlet of Might", "Rotten Old Buckler"], difficulty: 3 },
      { name: "Names with 'Strike'", words: ["Fire Tenet: Strike First", "Shock Striker", "Enlightened Strike", "Surging Strike"], difficulty: 4 },
    ],
  },
  {
    id: 37,
    groups: [
      { name: "Elemental Heroes", words: ["Oldhim", "Verdance", "Jarl", "Lexi"], difficulty: 1 },
      { name: "Cards with Rupture", words: ["Rise Up", "Liquefy", "Red Hot", "Lava Burst"], difficulty: 2 },
      { name: "Assassin Attack Reactions", words: ["Spreading Plague", "Spike with Inertia", "Incision", "Razor's Edge"], difficulty: 3 },
      { name: "Names with 'Light'", words: ["Engulfing Light", "Lightning Press", "Arc Lightning", "Light of Sol"], difficulty: 4 },
    ],
  },
  {
    id: 38,
    groups: [
      { name: "Ninja Heroes", words: ["Zen", "Fai", "Katsu", "Benji"], difficulty: 1 },
      { name: "Cards with Reload", words: ["Bolt'n' Shot", "Take Cover", "Poison the Tips", "Reel In"], difficulty: 2 },
      { name: "Assassin Weapons", words: ["Spider's Bite", "Orbitoclast", "Graven Call", "Mark of the Huntsman"], difficulty: 3 },
      { name: "Legendaries from Arcane Rising", words: ["Skullbone Crosswrap", "Grasp of the Arknight", "Teklo Foundry Heart", "Arcanite Skullcap"], difficulty: 4 },
    ],
  },
  {
    id: 39,
    groups: [
      { name: "Ranger Heroes", words: ["Riptide", "Azalea", "Lexi", "Marlynn"], difficulty: 1 },
      { name: "Generic Attack Reactions", words: ["Nip at the Heels", "Pummel", "Blade Flash", "Razor Reflex"], difficulty: 2 },
      { name: "Warrior Equipment", words: ["Flat Trackers", "Helm of Sharp Eye", "Soulbond Resolve", "Helm of Halo's Grace"], difficulty: 3 },
      { name: "Names with 'Dragon'", words: ["Art of the Dragon: Claw", "Tooth of the Dragon", "Defang the Dragon", "Drop of Dragon Blood"], difficulty: 4 },
    ],
  },
  {
    id: 40,
    groups: [
      { name: "Illusionist Heroes", words: ["Zyggy", "Enigma", "Prism", "Dromai"], difficulty: 1 },
      { name: "Generic Defense Reactions", words: ["Sink Below", "Fate Foreseen", "That All You Got?", "Hold the Line"], difficulty: 2 },
      { name: "Fabled Gems", words: ["Grandeur of Valahai", "Master Cog", "Eye of Ophidia", "Schism of Chaos"], difficulty: 3 },
      { name: "Names with 'Gold'", words: ["Gold", "Gallantry Gold", "Hala Goldenhelm", "Wage Gold"], difficulty: 4 },
    ],
  },
  {
    id: 41,
    groups: [
      { name: "Tokens", words: ["Marked", "Copper", "Frailty", "Quicken"], difficulty: 1 },
      { name: "Generic Defense Reactions", words: ["Springboard Somersault", "Evasive Leap", "Rise Above", "Lay Low"], difficulty: 2 },
      { name: "Bows", words: ["Sandscour Greatbow", "Dreadbore", "Shiver", "Death Dealer"], difficulty: 3 },
      { name: "Names with 'Fire'", words: ["Fire that Burns Within", "Firewall", "Misfire Dampener", "Draco Fire"], difficulty: 4 },
    ],
  },
  {
    id: 42,
    groups: [
      { name: "Rarities", words: ["Legendary", "Fabled", "Super Rare", "Rare"], difficulty: 1 },
      { name: "Cards with Spectra", words: ["Merciful Retribution", "Parable of Humility", "Ode to Wrath", "Genesis"], difficulty: 2 },
      { name: "Mechanologist Equipment", words: ["Evo Steel Soul Processor", "Adaptive Plating", "Evo Steel Soul Tower", "Achilles Accelerator"], difficulty: 3 },
      { name: "Names with 'Rune'", words: ["Runerager Swarm", "Runechant of Greed", "Nullrune Boots", "Revel in Runeblood"], difficulty: 4 },
    ],
  },
  {
    id: 43,
    groups: [
      { name: "Zones", words: ["Combat Chain", "Banished", "Deck", "Arsenal"], difficulty: 1 },
      { name: "Dragon Allies", words: ["Dominia", "Cromai", "Yendurai", "Azvolai"], difficulty: 2 },
      { name: "Mechanologist Weapons", words: ["Teklo Plasma Pistol", "Teklo Leveler", "Symbiosis Shot", "Spitfire"], difficulty: 3 },
      { name: "Names with 'Soul'", words: ["Art of Desire: Soul", "Soul Cleaver", "Dig for Souls", "Evo Steel Soul Memory"], difficulty: 4 },
    ],
  },
  {
    id: 44,
    groups: [
      { name: "Rarities", words: ["Fabled", "Majestic", "Common", "Legendary"], difficulty: 1 },
      { name: "Cards with Crush", words: ["Cartilage Crush", "Flatten the Field", "Boulder Drop", "Debilitate"], difficulty: 2 },
      { name: "Hammers", words: ["Moment Maker", "Winter's Wail", "Gavel of Natural Order", "Shield Beater"], difficulty: 3 },
      { name: "Names with 'Steel'", words: ["Steelbraid Buckler", "Reinforce Steel", "Steelblade Supremacy", "Beckon Steel"], difficulty: 4 },
    ],
  },
  {
    id: 45,
    groups: [
      { name: "Draconic Heroes", words: ["Emperor", "Cindra", "Fang", "Fai"], difficulty: 1 },
      { name: "Heroes in Arcane Rising", words: ["Dash", "Viserai", "Kano", "Azalea"], difficulty: 2 },
      { name: "Ranger Equipment", words: ["Target Totalizer", "Flight Path", "Sharp Shooters", "Bolt'n Boots"], difficulty: 3 },
      { name: "Names with 'Flame'", words: ["Flamecall Awakening", "Enflame the Firebrand", "Inflame", "Engulfing Flamewave"], difficulty: 4 },
    ],
  },
  {
    id: 46,
    groups: [
      { name: "Equipment Slots", words: ["Head", "Arms", "Legs", "Chest"], difficulty: 1 },
      { name: "Cards with Dominate", words: ["Buckle", "Herald of Erudition", "Glacial Footsteps", "Nourishing Emptiness"], difficulty: 2 },
      { name: "Viserai Specializations", words: ["Become the Arknight", "Sonata Fantasmia", "Bequest the Vast Beyond", "Usurp the Shadow Throne"], difficulty: 3 },
      { name: "Names with 'Frost'", words: ["Frosting", "Frost Fang", "Frosthaven Sheath", "Sigil of Permafrost"], difficulty: 4 },
    ],
  },
  {
    id: 47,
    groups: [
      { name: "Brute Heroes", words: ["Rhinar", "Tuffnut", "Kayo", "Levia"], difficulty: 1 },
      { name: "Cards with Rune Gate", words: ["Eloquent Eulogy", "Vantom Banshee", "Vantom Wraith", "Rift Skitter"], difficulty: 2 },
      { name: "Rhinar Specializations", words: ["Monstrous Veil", "Alpha Instinct", "Show No Mercy", "Alpha Rampage"], difficulty: 3 },
      { name: "Majestics from Dusk till Dawn", words: ["Anthem of Spring", "Blood Dripping Frenzy", "Diabolic Offering", "Banneret of Protection"], difficulty: 4 },
    ],
  },
  {
    id: 48,
    groups: [
      { name: "Booster Sets", words: ["Rosetta", "The Hunted", "Dynasty", "Uprising"], difficulty: 1 },
      { name: "Cards with Rune Gate", words: ["Widespread Destruction", "Widespread Ruin", "Deathly Wail", "Vantom Wraith"], difficulty: 2 },
      { name: "Daggers", words: ["Beckoning Mistblade", "Claw of Vynserakai", "Hunter's Klaive", "Quicksilver Dagger"], difficulty: 3 },
      { name: "Legendaries from Monarch", words: ["Vestige of Sol", "Carrion Husk", "Eclipse", "Phantasmal Footsteps"], difficulty: 4 },
    ],
  },
  {
    id: 49,
    groups: [
      { name: "Assassin Heroes", words: ["Nuu", "Dr. Mortimer", "Arakni", "Uzuri"], difficulty: 1 },
      { name: "Cards with Decompose", words: ["Summer's Fall", "Plow Under", "Felling of the Crown", "Cadaverous Tilling"], difficulty: 2 },
      { name: "Wizard Equipment", words: ["Constella Waves", "Gloves of Erasure", "Conduit of Frostburn", "Robe of Rapture"], difficulty: 3 },
      { name: "Legendaries from Dynasty", words: ["Spirit of Eirina", "Crown of Dominion", "Invoke Suraya", "Blacktek Whisperers"], difficulty: 4 },
    ],
  },
  {
    id: 50,
    groups: [
      { name: "Shadow Heroes", words: ["Chane", "Malice", "Vynnset", "Levia"], difficulty: 1 },
      { name: "Cards with Surge", words: ["Swell Tidings", "Mind Warp", "Sap", "Glyph Overlay"], difficulty: 2 },
      { name: "Victor Specializations", words: ["Aurum Aegis", "The Golden Son", "Golden Glare", "Visit Goldmane Estate"], difficulty: 3 },
      { name: "Names with 'Soul'", words: ["Soul Bond Belief", "Soulbead Strike", "Aspect of Tiger: Soul", "Soulbond Resolve"], difficulty: 4 },
    ],
  },
  {
    id: 51,
    groups: [
      { name: "Set Codes", words: ["WTR", "CRU", "MST", "ELE"], difficulty: 1 },
      { name: "Cards with Suspense", words: ["Up on a Pedestal", "Dramatic Pause", "Head Banging Chorus", "Leave Them Hanging"], difficulty: 2 },
      { name: "Arrows", words: ["Infecting Shot", "Sic 'Em Shot", "Red in the Ledger", "Murkmire Grapnel"], difficulty: 3 },
      { name: "Names with 'Shadow'", words: ["Shadow Puppetry", "Engulfing Shadows", "Spew Shadow", "Seeping Shadows"], difficulty: 4 },
    ],
  },
  {
    id: 52,
    groups: [
      { name: "Equipment Slots", words: ["Arms", "Head", "Legs", "Chest"], difficulty: 1 },
      { name: "Cards with Stealth", words: ["Undercover Acquisition", "Back Stab", "Reaper's Call", "Sedate"], difficulty: 2 },
      { name: "Ranger Weapons", words: ["Barbed Castaway", "Shiver", "Farflight Longbow", "Dreadbore"], difficulty: 3 },
      { name: "Names with 'Crush'", words: ["Crush Confidence", "Crippling Crush", "Skull Crushers", "Cranial Crush"], difficulty: 4 },
    ],
  },
  {
    id: 53,
    groups: [
      { name: "Warrior Heroes", words: ["Boltyn", "Hala", "Olympia", "Dorinthea"], difficulty: 1 },
      { name: "Cards with Fusion", words: ["Ice Eternal", "Force of Nature", "Arcanic Shockwave", "Endless Winter"], difficulty: 2 },
      { name: "Guns", words: ["Plasma Barrel Shot", "Teklo Blaster", "Spitfire", "Teklo Leveler"], difficulty: 3 },
      { name: "Names with 'Blood'", words: ["Bloodsheath Skeleta", "Bloodrush Bellow", "Bloodrot Trap", "Art of the Dragon: Blood"], difficulty: 4 },
    ],
  },
  {
    id: 54,
    groups: [
      { name: "Warrior Heroes", words: ["Boltyn", "Hala", "Kassai", "Olympia"], difficulty: 1 },
      { name: "Heroes in Super Slam", words: ["Pleiades", "Lyath Goldmane", "Tuffnut", "Kayo"], difficulty: 2 },
      { name: "Brute Equipment", words: ["Savage Sash", "Barkbone Strapping", "Spoiled Skull", "Scowling Flesh Bag"], difficulty: 3 },
      { name: "Names with 'Rune'", words: ["Douse in Runeblood", "Runebleed Robe", "Nullrune Robe", "Runehold Release"], difficulty: 4 },
    ],
  },
  {
    id: 55,
    groups: [
      { name: "Brute Heroes", words: ["Rhinar", "Kayo", "Tuffnut", "Levia"], difficulty: 1 },
      { name: "Cards with Boost", words: ["Twin Drive", "Steel Street Hoons", "Data Link", "Pulsewave Harpoon"], difficulty: 2 },
      { name: "Runeblade Weapons", words: ["Star Fall", "Scepter of Pain", "Flail of Agony", "Annals of Sutcliffe"], difficulty: 3 },
      { name: "Names with 'Aether'", words: ["Aether Hail", "Stir the Aetherwinds", "Aetherize", "Absorb in Aether"], difficulty: 4 },
    ],
  },
  {
    id: 56,
    groups: [
      { name: "Talents", words: ["Earth", "Shadow", "Royal", "Ice"], difficulty: 1 },
      { name: "Cards with Blood Debt", words: ["Requiem for the Damned", "Mutated Mass", "Ghostly Visit", "Dabble in Darkness"], difficulty: 2 },
      { name: "Warrior Weapons", words: ["Beaming Blade", "Hot Streak", "Golden Grail", "Zenith Blade"], difficulty: 3 },
      { name: "Legendaries from Dusk till Dawn", words: ["Dyadic Carapace", "Scowling Flesh Bag", "Diadem of Dreamstate", "Ironsong Versus"], difficulty: 4 },
    ],
  },
  {
    id: 57,
    groups: [
      { name: "Zones", words: ["Graveyard", "Pitch", "Deck", "Banished"], difficulty: 1 },
      { name: "Cards with Mark", words: ["Hunt the Hunter", "Mark with Magma", "Smoke Out", "Two Sides to the Blade"], difficulty: 2 },
      { name: "Landmarks", words: ["Treasure Island", "Great Library of Solana", "Deathmatch Arena", "Mistcloak Gully"], difficulty: 3 },
      { name: "Names with 'Skull'", words: ["Shrill of Skullform", "Skull Candy", "Golden Skull", "Splatter Skull"], difficulty: 4 },
    ],
  },
  {
    id: 58,
    groups: [
      { name: "Guardian Heroes", words: ["Bravo", "Betsy", "Valda", "Victor Goldmane"], difficulty: 1 },
      { name: "Cards with Beat Chest", words: ["Smell Fear", "Bare Destruction", "Bonebreaker Bellow", "Rawhide Rumble"], difficulty: 2 },
      { name: "Ranger Weapons", words: ["Sandscour Greatbow", "Red Liner", "Redspine Manta", "Dreadbore"], difficulty: 3 },
      { name: "Majestics from Arcane Rising", words: ["Command and Conquer", "High Octane", "Lesson in Lava", "Spark of Genius"], difficulty: 4 },
    ],
  },
  {
    id: 59,
    groups: [
      { name: "Booster Sets", words: ["High Seas", "Bright Lights", "Outsiders", "Monarch"], difficulty: 1 },
      { name: "Cards with Phantasm", words: ["Herald of Judgment", "Enigma Chimera", "Herald of Tenacity", "Phantom Tidemaw"], difficulty: 2 },
      { name: "Traps", words: ["Inertia Trap", "Tripwire Trap", "Den of the Spider", "Rune Snare"], difficulty: 3 },
      { name: "Legendaries from Monarch", words: ["Doomsday", "Valiant Dynamo", "Carrion Husk", "Vestige of Sol"], difficulty: 4 },
    ],
  },
  {
    id: 60,
    groups: [
      { name: "Draconic Heroes", words: ["Emperor", "Cindra", "Fang", "Dromai"], difficulty: 1 },
      { name: "Cards with Opt", words: ["Opal Amulet", "Micro-processor", "Aether Spindle", "Blood Tribute"], difficulty: 2 },
      { name: "Assassin Attack Reactions", words: ["Scar Tissue", "Shred", "Take Up the Mantle", "Spike with Bloodrot"], difficulty: 3 },
      { name: "World Champions", words: ["Michael Jaszczur", "Grzegorz Kowalski", "Nicolas Jamoulle", "Michael Hamilton"], difficulty: 4 },
    ],
  },
  {
    id: 61,
    groups: [
      { name: "Assassin Heroes", words: ["Dr. Mortimer", "Nuu", "Uzuri", "Arakni"], difficulty: 1 },
      { name: "Cards with Crush", words: ["Crush the Weak", "Righteous Cleansing", "Buckling Blow", "Mangle"], difficulty: 2 },
      { name: "Riptide Specializations", words: ["Murky Water", "Driftwood Quiver", "Buzzsaw Trap", "Take the Bait"], difficulty: 3 },
      { name: "Majestics from Uprising", words: ["Invoke Dracona Optimai", "Double Strike", "Insidious Chill", "Burn Them All"], difficulty: 4 },
    ],
  },
  {
    id: 62,
    groups: [
      { name: "Classes", words: ["Assassin", "Guardian", "Pirate", "Warrior"], difficulty: 1 },
      { name: "Cards with Watery Grave", words: ["Sapphire Amulet", "Ruby Amulet", "Barnacle", "Swabbie"], difficulty: 2 },
      { name: "Warrior Attack Reactions", words: ["Into the Muck", "Courageous Steelhand", "In the Swing", "Agile Engagement"], difficulty: 3 },
      { name: "Majestics from Welcome to Rathe", words: ["Crazy Brew", "Reckless Swing", "Last Ditch Effort", "Show Time!"], difficulty: 4 },
    ],
  },
  {
    id: 63,
    groups: [
      { name: "Assassin Heroes", words: ["Dr. Mortimer", "Nuu", "Uzuri", "Arakni"], difficulty: 1 },
      { name: "Cards with Clash", words: ["Clash of Vigor", "Pec Perfect", "Test of Iron Grip", "Stonewall Impasse"], difficulty: 2 },
      { name: "Brute Equipment", words: ["Beaten Trackers", "Bone Vizier", "Skullhorn", "Hide Tanner"], difficulty: 3 },
      { name: "Majestics from Outsiders", words: ["Gore Belching", "Codex of Frailty", "Amnesia", "Down and Dirty"], difficulty: 4 },
    ],
  },
  {
    id: 64,
    groups: [
      { name: "Tokens", words: ["Ponder", "Vigor", "Courage", "Might"], difficulty: 1 },
      { name: "Generic Instants", words: ["Snag", "Even Bigger Than That!", "Reinforce the Line", "Arcane Polarity"], difficulty: 2 },
      { name: "Runeblade Weapons", words: ["Dread Scythe", "Reaping Blade", "Flail of Agony", "Duskblade"], difficulty: 3 },
      { name: "Fabled Cards", words: ["Heart of Fyendal", "Schism of Chaos", "Plague Hive", "Arknight Shard"], difficulty: 4 },
    ],
  },
  {
    id: 65,
    groups: [
      { name: "Formats", words: ["Blitz", "Commoner", "Silver Age", "Sealed"], difficulty: 1 },
      { name: "Heroes in Dusk till Dawn", words: ["Boltyn", "Prism", "Vynnset", "Levia"], difficulty: 2 },
      { name: "Illusionist Weapons", words: ["Iris of Reality", "Aphrodias", "Storm of Sandikai", "Luminaris"], difficulty: 3 },
      { name: "Names with 'Bone'", words: ["Jittery Bones", "Boneyard Marauder", "Bone Barrier", "Rattle Bones"], difficulty: 4 },
    ],
  },
  {
    id: 66,
    groups: [
      { name: "Ranger Heroes", words: ["Riptide", "Azalea", "Lexi", "Marlynn"], difficulty: 1 },
      { name: "Cards with Charge", words: ["Bravery of the Blade", "Express Lightning", "V of the Vanguard", "Prayer of Bellona"], difficulty: 2 },
      { name: "Illusionist Equipment", words: ["Starfield Touch", "Meridian Pathway", "Wave of Reality", "Starfield Veil"], difficulty: 3 },
      { name: "Names with 'Thunder'", words: ["Rolling Thunder", "Channel Thunder Steppe", "Thunderous Retort", "Thunder Quake"], difficulty: 4 },
    ],
  },
  {
    id: 67,
    groups: [
      { name: "Pirate Heroes", words: ["Gravy Bones", "Scurv", "Puffin", "Marlynn"], difficulty: 1 },
      { name: "Cards with Spellvoid", words: ["Spellbane Aegis", "Widow Web Crawler", "Widow Veil Respirator", "Spell Fray Leggings"], difficulty: 2 },
      { name: "Guardian Equipment", words: ["Seasoned Saviour", "Earthlore Bounty", "Tiara of Suspense", "Bastion of Duty"], difficulty: 3 },
      { name: "Names with 'Thunder'", words: ["Thunderous Retort", "Channel Thunder Steppe", "Rolling Thunder", "Thunder Quake"], difficulty: 4 },
    ],
  },
  {
    id: 68,
    groups: [
      { name: "Classes", words: ["Wizard", "Ninja", "Guardian", "Runeblade"], difficulty: 1 },
      { name: "Cards with Decompose", words: ["Sowing Thorns", "Blossoming Decay", "Rootbound Carapace", "Chorus of Rotwood"], difficulty: 2 },
      { name: "Runeblade Equipment", words: ["Vexing Quillhand", "Face Purgatory", "Grimoire of the Haunt", "Starlight Striders"], difficulty: 3 },
      { name: "Legendaries from Uprising", words: ["Crown of Providence", "Flamescale Furnace", "Coronet Peak", "Tiger Stripe Shuko"], difficulty: 4 },
    ],
  },
  {
    id: 69,
    groups: [
      { name: "Guardian Heroes", words: ["Oldhim", "Valda", "Bravo", "Jarl"], difficulty: 1 },
      { name: "Heroes in Rosetta", words: ["Briar", "Aurora", "Florian", "Oscilio"], difficulty: 2 },
      { name: "Warrior Weapons", words: ["Hatchet of Mind", "Obsidian Fire Vein", "Celebrant Broadsword", "Cintari Saber"], difficulty: 3 },
      { name: "Names with 'Skull'", words: ["Skull Crack", "Numbskull Charm", "Splatter Skull", "Skullhorn"], difficulty: 4 },
    ],
  },
  {
    id: 70,
    groups: [
      { name: "Talents", words: ["Lightning", "Earth", "Light", "Elemental"], difficulty: 1 },
      { name: "Cards with Transcend", words: ["A Drop in the Ocean", "Homage to Ancestors", "Stir the Pot", "Preserve Tradition"], difficulty: 2 },
      { name: "Hammers", words: ["Redwood Hammer", "High Riser", "Lionclaw Maul", "Hammer of Havenhold"], difficulty: 3 },
      { name: "Legendaries from Dusk till Dawn", words: ["Empyrean Rapture", "Diadem of Dreamstate", "Dyadic Carapace", "Soulbond Resolve"], difficulty: 4 },
    ],
  },
  {
    id: 71,
    groups: [
      { name: "Pirate Heroes", words: ["Gravy Bones", "Scurv", "Puffin", "Marlynn"], difficulty: 1 },
      { name: "Heroes in Welcome to Rathe", words: ["Dorinthea", "Katsu", "Bravo", "Rhinar"], difficulty: 2 },
      { name: "Axes", words: ["Hatchet of Mind", "Mini Meataxe", "Ravenous Meataxe", "Moment Maker"], difficulty: 3 },
      { name: "Names with 'Moon'", words: ["Moon Wish", "First Tenet of Chi: Moon", "Funeral Moon", "Moonshot"], difficulty: 4 },
    ],
  },
  {
    id: 72,
    groups: [
      { name: "Elemental Heroes", words: ["Verdance", "Iyslander", "Briar", "Jarl"], difficulty: 1 },
      { name: "World Championship Cities", words: ["San Jose", "Paris", "Philadelphia", "Osaka"], difficulty: 2 },
      { name: "Landmarks", words: ["Treasure Island", "Mistcloak Gully", "Deathmatch Arena", "Great Library of Solana"], difficulty: 3 },
      { name: "Majestics from Arcane Rising", words: ["Sonic Boom", "Mordred Tide", "Blazing Aether", "Rusted Relic"], difficulty: 4 },
    ],
  },
  {
    id: 73,
    groups: [
      { name: "Guardian Heroes", words: ["Pleiades", "Betsy", "Valda", "Victor Goldmane"], difficulty: 1 },
      { name: "Cards with Contract", words: ["Viral Sampling", "Eviscerate the Enervated", "Tailored Targeting", "Leave No Witnesses"], difficulty: 2 },
      { name: "Assassin Weapons", words: ["Nerve Scalpel", "Graphene Chelicera", "Humour Plunge", "Scale Peeler"], difficulty: 3 },
      { name: "Names with 'Blood'", words: ["Blood Harvest", "Lace with Bloodrot", "Runeblood Barrier", "Bloodsheath Skeleta"], difficulty: 4 },
    ],
  },
  {
    id: 74,
    groups: [
      { name: "Runeblade Heroes", words: ["Aurora", "Chane", "Florian", "Viserai"], difficulty: 1 },
      { name: "Cards with Galvanize", words: ["Tough Old Wrench", "Infuse Titanium", "Teeth of the Cog", "Golden Skywarden"], difficulty: 2 },
      { name: "Daggers", words: ["Kiss of Death", "Quicksilver Dagger", "Humour Plunge", "Spider's Bite"], difficulty: 3 },
      { name: "Names with 'Fire'", words: ["Evo Rapid Fire", "Quickfire", "Fire and Brimstone", "Return Fire"], difficulty: 4 },
    ],
  },
  {
    id: 75,
    groups: [
      { name: "Brute Heroes", words: ["Rhinar", "Tuffnut", "Kayo", "Levia"], difficulty: 1 },
      { name: "Cards with Stealth", words: ["Infiltrate", "Bonds of Agony", "Art of Desire: Body", "Persuasive Prognosis"], difficulty: 2 },
      { name: "Wizard Weapons", words: ["Seerstone", "Surgent Aethertide", "Aether Conduit", "Waning Moon"], difficulty: 3 },
      { name: "Names with 'Heart'", words: ["Evo Heartdrive", "Heart of Vengeance", "Heartened Cross Strap", "Lead with Heart"], difficulty: 4 },
    ],
  },
  {
    id: 76,
    groups: [
      { name: "Formats", words: ["Draft", "Classic Constructed", "Silver Age", "Living Legend"], difficulty: 1 },
      { name: "Cards with Overpower", words: ["Annihilator Engine", "Nitro Mechanoid", "Down But Not Out", "Sonata Dystopia"], difficulty: 2 },
      { name: "Olympia Specializations", words: ["Golden Gait", "Visit the Prize Room", "Golden Gauntlets", "Up the Ante"], difficulty: 3 },
      { name: "Names with 'Storm'", words: ["Stormwind Sheath", "Stormshard", "Stormwhirl", "Storm Striders"], difficulty: 4 },
    ],
  },
  {
    id: 77,
    groups: [
      { name: "Zones", words: ["Combat Chain", "Hand", "Arsenal", "Pitch"], difficulty: 1 },
      { name: "Heroes in Welcome to Rathe", words: ["Dorinthea", "Katsu", "Bravo", "Rhinar"], difficulty: 2 },
      { name: "Kassai Specializations", words: ["Blood on Her Hands", "Blood Follows Blade", "Raise an Army", "Hood of Red Sand"], difficulty: 3 },
      { name: "Names with 'Crown'", words: ["Corrupted Crown", "Crown of Everbloom", "Four Feathers One Crown", "Carrion Crown"], difficulty: 4 },
    ],
  },
  {
    id: 78,
    groups: [
      { name: "Wizard Heroes", words: ["Blaze", "Iyslander", "Verdance", "Kano"], difficulty: 1 },
      { name: "Cards with Temper", words: ["Warband of Bellona", "Paragon Plate", "Gauntlets of Iron Will", "Nitro Mechanoid"], difficulty: 2 },
      { name: "Guardian Weapons", words: ["Pile Driver", "Winter's Wail", "High Riser", "Lionclaw Maul"], difficulty: 3 },
      { name: "Majestics from Welcome to Rathe", words: ["Last Ditch Effort", "Spinal Crush", "Rout", "Crippling Crush"], difficulty: 4 },
    ],
  },
  {
    id: 79,
    groups: [
      { name: "Elemental Heroes", words: ["Oldhim", "Iyslander", "Briar", "Florian"], difficulty: 1 },
      { name: "Cards with Mark", words: ["Long Whisker Loyalty", "Hunt a Killer", "Vow of Vengeance", "Fresh from the Forge"], difficulty: 2 },
      { name: "Brute Weapons", words: ["Ball Breaker", "Bone Basher", "Romping Club", "Savage Claw"], difficulty: 3 },
      { name: "Names with 'Crush'", words: ["Crushing Headache", "Crush Confidence", "Spinal Crush", "Cranial Crush"], difficulty: 4 },
    ],
  },
  {
    id: 80,
    groups: [
      { name: "Wizard Heroes", words: ["Blaze", "Oscilio", "Verdance", "Kano"], difficulty: 1 },
      { name: "Heroes in Heavy Hitters", words: ["Kassai", "Betsy", "Victor Goldmane", "Olympia"], difficulty: 2 },
      { name: "Katsu Specializations", words: ["Lord of Wind", "Visit the Floating Dojo", "Mugenshi: RELEASE", "Retrace the Past"], difficulty: 3 },
      { name: "Names with 'Shadow'", words: ["Shadow of Ursur", "Piercing Shadow Vise", "Become the Shadow Lord", "Unbound by Shadow"], difficulty: 4 },
    ],
  },
  {
    id: 81,
    groups: [
      { name: "Set Codes", words: ["DYN", "UPR", "ROS", "OMN"], difficulty: 1 },
      { name: "Heroes in High Seas", words: ["Gravy Bones", "Scurv", "Puffin", "Marlynn"], difficulty: 2 },
      { name: "Guns", words: ["Symbiosis Shot", "Cogwerx Blunderbuss", "Plasma Barrel Shot", "Hanabi Blaster"], difficulty: 3 },
      { name: "Majestics from Monarch", words: ["Tome of Divinity", "Sonata Arcanix", "Mark of the Beast", "Invert Existence"], difficulty: 4 },
    ],
  },
];
