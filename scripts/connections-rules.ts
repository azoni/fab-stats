/**
 * What a Connections group name claims, checked against the card data.
 * scripts/game-banks.test.ts runs every puzzle through these rules: a word has
 * to fit its own group, and may not fit any of the other three.
 */
import { cards } from "@flesh-and-blood/cards";

type Card = (typeof cards)[number];

export interface GroupRule {
  /** The word belongs in the group, in every version of the card. */
  fits: (word: string) => boolean;
  /** Someone could argue that the word belongs in the group. */
  touches: (word: string) => boolean;
}

/** Heroes as the puzzles name them. The value is how their cards' names begin, where that differs. */
const PUZZLE_HEROES: Record<string, string> = {
  Arakni: "", Aurora: "", Azalea: "", Benji: "", Betsy: "", Blaze: "", Boltyn: "Ser Boltyn", Bravo: "", Briar: "", Chane: "",
  Cindra: "", Dash: "", "Data Doll": "", Dorinthea: "", Dromai: "", Emperor: "", Enigma: "", Fai: "", Fang: "", Florian: "",
  "Gravy Bones": "", Hala: "", Ira: "", Iyslander: "", Jarl: "", Kano: "", Kassai: "", Katsu: "", Kayo: "", Levia: "", Lexi: "",
  "Lyath Goldmane": "", Malice: "", Marlynn: "", Maxx: "", "Dr. Mortimer": "", Nuu: "", Oldhim: "", Olympia: "", Oscilio: "",
  Pleiades: "", Prism: "", Puffin: "", Rhinar: "", Riptide: "", Scurv: "", Teklovossen: "", Tuffnut: "", Uzuri: "", Valda: "",
  Verdance: "", "Victor Goldmane": "", Viserai: "", Vynnset: "", Zen: "", Zyggy: "",
};

/** Group names that stand for one type or subtype printed on the card. */
const KINDS: Record<string, string> = {
  Arrows: "Arrow", Axes: "Axe", Bows: "Bow", Daggers: "Dagger", "Dragon Allies": "Dragon", "Fabled Gems": "Gem", Guns: "Gun",
  Hammers: "Hammer", Items: "Item", Landmarks: "Landmark", "Off-Hands": "Off-Hand", Staves: "Staff", Swords: "Sword", Tokens: "Token",
  Traps: "Trap",
};

/** Groups that aren't about cards: the words that belong, and others someone could argue for. */
const LISTS: Record<string, { words: string[]; also?: string[] }> = {
  "Equipment Slots": { words: ["Head", "Chest", "Arms", "Legs"] },
  Classes: { words: ["Assassin", "Brute", "Guardian", "Illusionist", "Necromancer", "Ninja", "Pirate", "Ranger", "Runeblade", "Warrior", "Wizard"], also: ["Mechanologist", "Bard", "Merchant", "Shapeshifter", "Thief"] },
  Talents: { words: ["Chaos", "Draconic", "Earth", "Elemental", "Ice", "Light", "Lightning", "Mystic", "Royal", "Shadow"], also: ["Revered", "Reviled"] },
  Formats: { words: ["Blitz", "Classic Constructed", "Commoner", "Draft", "Living Legend", "Sealed", "Silver Age"], also: ["Golden Age", "Open", "Ultimate Pit Fight"] },
  Rarities: { words: ["Common", "Fabled", "Legendary", "Majestic", "Rare", "Super Rare"], also: ["Basic", "Marvel", "Promo", "Token"] },
  Zones: { words: ["Arsenal", "Banished", "Combat Chain", "Deck", "Graveyard", "Hand", "Pitch"], also: ["Head", "Chest", "Arms", "Legs", "Hero", "Soul", "Stack", "Weapon"] },
  "Set Codes": { words: ["WTR", "ARC", "CRU", "MON", "ELE", "EVR", "UPR", "DYN", "OUT", "DTD", "EVO", "HVY", "MST", "ROS", "HNT", "SEA", "SUP", "OMN"] },
  "Booster Sets": { words: ["Monarch", "Everfest", "Uprising", "Dynasty", "Outsiders", "Bright Lights", "Heavy Hitters", "Rosetta", "The Hunted", "High Seas", "Super Slam"] },
  "World Championship Cities": { words: ["San Jose", "Barcelona", "Osaka", "Philadelphia", "Paris"] },
  "Pro Tour Cities": { words: ["New Jersey", "Baltimore", "Los Angeles", "Amsterdam", "London", "Singapore", "Yokohama"], also: ["Lille"] },
  "World Champions": { words: ["Michael Hamilton", "Alexandros Argyriou", "Grzegorz Kowalski", "Michael Jaszczur", "Nicolas Jamoulle"] },
};

const has = (list: readonly unknown[] | undefined, value: string) => (list ?? []).some((entry) => String(entry) === value);
const kindOf = (card: Card, kind: string) => has(card.types, kind) || has(card.subtypes, kind);
const day = (card: Card) => String(card.firstReleaseDate).slice(0, 10);

const versions = new Map<string, Card[]>();
function cardsFor(word: string): Card[] {
  let found = versions.get(word);
  if (!found) {
    const start = word in PUZZLE_HEROES ? PUZZLE_HEROES[word] || word : null;
    found = cards.filter((card) =>
      start ? has(card.types, "Hero") && card.name.startsWith(start) : card.name === word && !has(card.types, "Hero"),
    );
    versions.set(word, found);
  }
  return found;
}

/** The day a set came out: the most common first printing among its cards. */
const setDays = new Map<string, string>();
function setDay(set: string): string {
  let known = setDays.get(set);
  if (!known) {
    const count = new Map<string, number>();
    for (const card of cards) if (has(card.sets, set)) count.set(day(card), (count.get(day(card)) ?? 0) + 1);
    known = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    setDays.set(set, known);
  }
  return known;
}

const rule = (test: (card: Card) => boolean, alsoTouches: (card: Card, word: string) => boolean = () => false): GroupRule => ({
  fits: (word) => cardsFor(word).length > 0 && cardsFor(word).every(test),
  touches: (word) => cardsFor(word).some((card) => test(card) || alsoTouches(card, word)),
});

export function ruleFor(group: string): GroupRule | null {
  let m: RegExpMatchArray | null;
  if (LISTS[group]) {
    const { words, also = [] } = LISTS[group];
    return { fits: (word) => words.includes(word), touches: (word) => words.includes(word) || also.includes(word) };
  }
  if (KINDS[group]) return rule((card) => kindOf(card, KINDS[group]));
  if (group === "Fabled Cards") return rule((card) => String(card.rarity) === "Fabled", (card) => has(card.rarities, "Fabled"));
  if ((m = group.match(/^Heroes in (.+)$/))) {
    const set = m[1];
    // A hero counts once any of their cards was in the set.
    const inSet = (word: string) => word in PUZZLE_HEROES && cardsFor(word).some((card) => has(card.sets, set));
    return setDay(set) ? { fits: inSet, touches: inSet } : null;
  }
  if ((m = group.match(/^(\S+) Heroes$/))) {
    const kind = m[1];
    return rule((card) => has(card.types, "Hero") && (has(card.classes, kind) || has(card.talents, kind)));
  }
  if ((m = group.match(/^Cards with (.+)$/))) {
    const keyword = m[1];
    const mention = new RegExp(`\\b${keyword}(s|ed|d)?\\b`, "i");
    return rule(
      (card) => has(card.keywords, keyword),
      (card, word) => mention.test(card.functionalText ?? "") || mention.test(word),
    );
  }
  if ((m = group.match(/^(.+) Specializations$/))) {
    const hero = m[1];
    return rule((card) => has(card.specializations, hero));
  }
  if ((m = group.match(/^(Legendaries|Majestics) from (.+)$/))) {
    const [, rarity, set] = m;
    const wanted = rarity === "Majestics" ? "Majestic" : "Legendary";
    return rule(
      (card) => String(card.rarity) === wanted && has(card.sets, set) && day(card) === setDay(set),
      (card) => has(card.rarities, wanted) && has(card.sets, set),
    );
  }
  if ((m = group.match(/^Names with '(.+)'$/))) {
    const text = m[1].toLowerCase();
    const inName = (word: string) => word.toLowerCase().includes(text);
    return { fits: (word) => cardsFor(word).length > 0 && inName(word), touches: inName };
  }
  if ((m = group.match(/^(\S+) (Weapons|Equipment|Attack Reactions|Defense Reactions|Instants)$/))) {
    const [, cls, type] = m;
    const wanted = type === "Equipment" ? type : type.slice(0, -1);
    return rule((card) => has(card.classes, cls) && has(card.types, wanted));
  }
  return null;
}
