/**
 * What counts as the place a match was played at.
 *
 * Imports take the venue from the lines above a GEM event, and organisers write all
 * kinds of things there: prizes ("4x Cold Foil Promo Cards"), a time slot ("Friday
 * 17:00"), rules, whole sentences, a player's name with a GEM ID, or the event's title.
 *
 * Two questions, answered here for the whole site and the server functions (which
 * import this file too, so it must not import anything):
 *
 *   normalizeVenueName  Can this be a place at all? Asked when a match is saved and for
 *                       a player's own statistics. When in doubt the text stays: a
 *                       match should keep what its player or GEM wrote.
 *   storeName           Is it the name of a store? Asked for the store pages and the
 *                       store search, where a title like "Armory Event" would lump
 *                       together players from all over the world.
 *
 * Both only drop a text or keep it. A changed spelling would be another address, and
 * leagues, merged stores and the store job find a store by its address.
 */

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?";
const TIME = "\\d{1,2}(?::\\d{2}\\s?(?:am|pm)?|\\s?(?:am|pm))";

/** Words that positively identify a real store, used to keep names that would otherwise
 *  look like a person or a price. */
const STORE_WORD =
  /\b(game|games|gaming|store|shop|shoppe|cards?|hobby|hobbies|tcg|ccg|comics?|collectib\w*|geek|dragons?|guild|castle|tavern|taverna|arena|battle|club|lounge|emporium|outpost|nexus|vault|realm|kingdom|toys?|play|meeple|dice|board|tabletop|nerd|wizard|goblin|troll|forge|anvil|sanctuary|cave|den|hub|central|house|world|land|zone|cafe|coffee|books?|manga|anime|otaku|dungeon|labyrinth|portal|gate|keep|bazaar|market|mart|depot|academy|league|society|association|centre|center)\b|\bcafé/i;

/** Legal forms at the end of a name mark a real business. */
const COMPANY =
  /(\bl\.?l\.?c\.?|\binc\.?|\bltda?\.?|\bllp\.?|\bgmbh|\bs\.?r\.?l\.?|\bs\.?a\.?s\.?|\bs\.?n\.?c\.?|\bpty\.?|\bcorp\.?|\bkft|\boy|\bd\.?o\.?o\.?|&\s*c\.?)\s*$/i;

/** Lines of a GEM page that say something about the event, not where it was. */
const EVENT_DETAIL: RegExp[] = [
  // Formats and ratings, alone on the line
  /^(classic constructed|constructed|blitz|commoner|silver age|golden age|living legend|sealed( deck)?|(booster )?draft|clash|ultimate pit fight|rated|not rated|unrated|competitive|casual|other)$/i,
  /^(xp modifier|record|rating)\b\W*[\d+-]/i,
  // Dates and times
  new RegExp(`^\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\b`, "i"),
  new RegExp(`^${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?$`, "i"),
  /^\d{4}([-./]\d{2}[-./]\d{2}|\s?[년年])/,
  /^\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?$/,
  new RegExp(`^${WEEKDAY}s?$`, "i"),
  new RegExp(`^(?:${WEEKDAY}\\W+)?${TIME}(?!\\w)`, "i"),
  // Prizes
  /^\W*(\d+\s?x|x\s?\d+)\s/i,
  /\b(cold|gold|rainbow) (cold )?foil|\brandom drop\b|\bextended art\b|\bpromo(tional)? cards?|\bawarded to\b/i,
  /^\W*(\d+(st|nd|rd|th)|top\s?\d+)\b( place)?\s*[:：–-]/i,
  // Scores and counts
  /^\d+\s*(players?|participants?)$/i,
  /^[+-]?\d+(\s*-\s*\d+)*$/,
  // Items of a list, headings, and "Price: …"
  /^([-–—•●►▪·,]\s|\*)/,
  /:$/,
  /^(price|cost|fee|entry|parking|prizes?|format( of play)?|rules enforcement level)\s*:/i,
  /^in[- ]?store\b/i,
];

/** Words from organisers' notes that store names don't use. */
const NOTE =
  /\b(entry fee|table fee|store credits?|booster packs?|will receive|players? (will|receive|must|can|should)|construct a deck|deck of exactly|deck ?list|card legality|legal as defined|prize support|participation prize|proxies|pre[- ]?regist\w*|please register|(sign ?up|register) (at|in|via|online|through|here)|payment|sold out|details in|refreshments|livestream|per person|per player|prizes? (are|will|be|awarded)|100% of|round the pool|(for|to|the) top ?\d+|top \d+ (will|receive|get)|\d+ min(ute)?s? to|doors open|check.?in|please (check|look|visit|see))\b|!\s*!/i;

const PRICE = /[¥€£]\s?\d|(^|\s)\$\s?\d/;
const LINK = /https?:|www\.\S|fabtcg\.com|\w\.[a-z]{2,4}\/\w/i;

/** The words sentences are made of, in the languages organisers write in. One of them can
 *  be part of a name ("Bring It Back Games"); two in a longer text are a note. */
const SENTENCE_WORDS = new Set(
  (
    "will be is are was your you ya our we us this these those please call contact message email register registration bring come join must should can cannot allowed " +
    "not from with for have has if when then before after until during only each minimum maximum legal banned winner winners participants prizes prize entry seat " +
    "seats spot spots ticket tickets available decks round rounds starts opens begins closed reserve secure questions held hosted payment " +
    "anmeldung teilnahme buchung bitte wird werden für unter über und auch kann erforderlich " +
    "venha para um uma com será cada seu mais todos fica localizada pagamento iscrizione richiesto pour vergeben"
  ).split(" "),
);

function isSentence(text: string): boolean {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  const found = words.filter((w) => SENTENCE_WORDS.has(w)).length;
  return (words.length >= 5 && found >= 2) || (words.length >= 3 && found >= 1 && /[.!?]$/.test(text));
}

/**
 * The venue as a match keeps it, or "" when the text can't be a place. Also takes off a
 * GEM ID at the end ("Example Games (12345678)"), so the store is one store.
 */
export function normalizeVenueName(raw: string | null | undefined): string {
  const text = (raw || "").trim().replace(/\s+/g, " ");
  const name = text.replace(/\s*\(\d{6,}\)\s*$/, "").trim();
  const hadId = name !== text;

  if (name.length <= 2 || !/\p{L}/u.test(name)) return "";
  if (LINK.test(name) || EVENT_DETAIL.some((re) => re.test(name))) return "";
  if (COMPANY.test(name)) return name;
  // "From the Ashes Gaming (closed)": the brackets are a remark on a store
  const plain = name.replace(/\([^)]*\)/g, " ").trim();
  if (NOTE.test(name) || isSentence(STORE_WORD.test(plain) ? plain : name)) return "";
  if (!STORE_WORD.test(name)) {
    if (PRICE.test(name)) return "";
    // Two to four words with a GEM ID are a player. A single word is more likely a store.
    const words = name.split(" ").length;
    if (hadId && words >= 2 && words <= 4 && !/\d/.test(name)) return "";
  }
  return name;
}

/** The venue to save with a match, or undefined for none. The match itself is always kept. */
export function sanitizeVenueForWrite(raw: string | null | undefined): string | undefined {
  return normalizeVenueName(raw) || undefined;
}

/** Titles that name an event wherever they appear. */
const EVENT_TITLE = new RegExp(
  [
    "pro ?quest",
    "road to nationals?",
    "battle hardened",
    "store championship",
    "pre-? ?release",
    "\\bnationals\\b",
    "world (?:tour|premiere|championship)",
    "(?:season|saison|stagione|temporada|s) ?\\d+ skirmish",
    "skirm[io]sh (?:season|saison|stagione|temporada|s ?\\d|\\d)",
    "^(?:the \\d+th )?calling\\b",
    "^flesh (?:and|&) blood\\b",
    "^(?:weekly|open|casual|single) (?:play|games?)$",
    "^\\d+(?:st|nd|rd|th)\\b.*\\barmou?ry\\b",
    "\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b",
    `\\b${TIME}(?!\\w)`,
  ].join("|"),
  "i",
);

/** Titles made of these words only ("Weekly Armory Event", "Friday Night Blitz", "Draft 2"). */
const TITLE_WORDS = new Set(
  (
    "armory armoury amory armor event events evento skirmish classic constructed blitz draft drafting sealed commoner tournament tournoi torneio pti demand ondemand"
  ).split(" "),
);
const TITLE_FILLERS = new Set(
  (
    "weekly monthly semanal hebdomadaire side super double triple first last final open casual competitive social community promo treasure pack kit type series season saison night day weekend " +
    "one two three four five six seven eight nine ten fun play learn to on the new year of de du da a and in at no vol w flesh blood fab cc ll upf deck " +
    // sets
    "welcome rathe arcane rising crucible war monarch tales aria everfest uprising dynasty outsiders dusk till dawn bright lights heavy hitters part mistveil rosetta hunted high seas slam compendium"
  ).split(" "),
);
const DATE_WORD = new RegExp(`^(?:${MONTH}|${WEEKDAY}s?|\\d+(?:st|nd|rd|th)?|[sw]\\d+)$`, "i");

function isEventTitle(name: string): boolean {
  if (EVENT_TITLE.test(name)) return true;
  const words = name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (
    words.some((w) => TITLE_WORDS.has(w)) &&
    words.every((w) => TITLE_WORDS.has(w) || TITLE_FILLERS.has(w) || DATE_WORD.test(w))
  );
}

/** The name of a store for the store pages, or "" when the text names an event or no place at all. */
export function storeName(raw: string | null | undefined): string {
  const name = normalizeVenueName(raw);
  return isEventTitle(name) ? "" : name;
}

/** A store's address, also the way to tell whether two spellings are one store. Latin
 *  letters lose their accents and case; other scripts stay as they are, so that shops
 *  in Taiwan, Japan or Korea have an address too. */
export function slugifyStoreName(name: string): string {
  return name.toLowerCase().replace(/(?![a-z0-9])(?:\P{L}|\p{Script=Latin})/gu, "");
}

/** The addresses of all stores among these venues. */
export function storeSlugs(venues: string[]): string[] {
  return [...new Set(venues.map((v) => slugifyStoreName(storeName(v))).filter((s) => s.length >= 2))];
}
