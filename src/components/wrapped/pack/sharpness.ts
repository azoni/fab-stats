/** With how many pixels the pack is drawn: fewer on a slow device, as long as that makes it faster. */

/** A picture that takes longer than this is a slow one */
const SLOW_MS = 24;
/** So many pictures tell how fast a device is */
const ENOUGH = 45;

/** Never fewer than this, for each pixel of the page. The year card at the end is there to be read
 *  and photographed. */
const LEAST = { moving: 1, end: 1.5 };
type Part = keyof typeof LEAST;

/** Thin gold lines and small letters need more pixels than an ordinary monitor has. A very large one
 *  has enough of them as it is. */
const FINE = { ratio: 1.5, pixels: 5_000_000 };
const MOST = 2;

interface Fineness {
  ratio: number;
  /** How it was before there were fewer pixels */
  before?: { ratio: number; ms: number };
}

export class Sharpness {
  private part: Part = "moving";
  private readonly parts: Record<Part, Fineness>;
  private average = 0;
  private count = 0;
  /** Fewer pixels don't help here */
  private decided = false;

  constructor(
    /** The pixels of the screen for each one of the page */
    private readonly own: number,
    width: number,
    height: number,
  ) {
    const fine = Math.min(FINE.ratio, Math.sqrt(FINE.pixels / (width * height)));
    const ratio = Math.max(fine, Math.min(own, MOST));
    this.parts = { moving: { ratio }, end: { ratio } };
  }

  get ratio(): number {
    return this.parts[this.part].ratio;
  }

  /** True: this part is drawn with another number of pixels than the one before. */
  enter(part: Part): boolean {
    if (part === this.part) return false;
    const { ratio } = this;
    this.part = part;
    this.count = 0;
    return this.ratio !== ratio;
  }

  /** A picture took this long. True: from now on with another number of pixels. */
  took(ms: number): boolean {
    // A single hitch doesn't make a device slow
    const counted = Math.min(ms, 60);
    this.average = this.count ? this.average + (counted - this.average) * 0.03 : Math.min(counted, SLOW_MS);
    const now = this.parts[this.part];
    if (++this.count < ENOUGH || this.average <= SLOW_MS || this.decided) return false;
    const { before } = now;
    if (before && this.average > before.ms * 0.9) {
      // It isn't the pixels: a phone that saves its battery never draws more than 30 pictures a second
      now.ratio = before.ratio;
      this.decided = true;
    } else {
      const fewer = Math.max(Math.min(LEAST[this.part], this.own), now.ratio - 0.5);
      if (fewer >= now.ratio) return false;
      now.before = { ratio: now.ratio, ms: this.average };
      now.ratio = fewer;
    }
    this.count = 0;
    return true;
  }
}
