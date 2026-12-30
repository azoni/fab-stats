import { Color, Group, Mesh, Vector2, Vector3, type IUniform, type ShaderMaterial, type Texture } from "three";
import { gsap } from "gsap";
import type { Rarity } from "@/lib/wrapped-cards";
import {
  CARD,
  cardMaterial,
  cardShape,
  dress,
  dustOf,
  FLAKES,
  flakesOf,
  LAMP,
  LIGHT,
  PACK,
  wallOf,
  wrapperOf,
} from "./models";
import { FOV, Studio } from "./studio";
import type { CardAssets, Film, Honor, Insets, OnStage, PackView, Stage, WrapperAssets } from "./view";

interface Card {
  /** Its place in the stack */
  group: Group;
  mat: ShaderMaterial;
  rest: { r: number; x: number; y: number };
  /** What the wall shows behind it */
  colors: Texture;
  rarity?: Rarity;
  honor?: Honor;
  /** Painting and print, gone when the card is exchanged */
  own: Texture[];
}

/** From one card of the stack to the next */
const GAP = 0.06;
/** How many cards of the stack are drawn: the ones further down can't be seen */
const DEEP = 3;
/** The camera on the wrapper and on a card */
const ON_PACK = { w: PACK.w, h: PACK.h, pad: 0.86 };
const ON_CARD = { w: CARD.w, h: CARD.h, pad: 0.9 };
/** Half the size of what throws the shadow */
const PACK_BODY = { w: PACK.w * 0.46, h: PACK.h / 2, on: 0 };
const CARD_BODY = { w: CARD.w / 2, h: CARD.h / 2, on: 1 };
/** The light behind a foil */
const BEHIND = { power: 0.3, rays: 0.22 };
/** How the foil leans in pictures: from here it shows the most */
const POSE = [-0.42, 0.3] as const;
/** How long a film stays on the year card */
const FILM_END = 3.2;

type Rgb = [r: number, g: number, b: number];

/** A color of the site as light: what's pale on a page would be nearly white behind a card. */
function deep(color: string): Rgb {
  const light = new Color(color).toArray();
  const most = Math.max(...light);
  return light.map((c) => (c / most) ** 1.7) as Rgb;
}

/**
 * The booster pack in three dimensions: a sealed wrapper that tears open, a stack of cards, and a
 * cold foil card that turns over. Everything on the cards is drawn before, by `draw-card.ts`.
 */
export class PackScene implements PackView {
  stage: Stage = "sealed";
  index = 0;
  private readonly studio: Studio;
  private readonly wall: ReturnType<typeof wallOf>;
  private readonly flakes: ReturnType<typeof flakesOf>;
  private readonly dust: ReturnType<typeof dustOf>;
  private readonly wrapper: ReturnType<typeof wrapperOf>;
  private readonly deck = new Group();
  private readonly shape = cardShape();
  private readonly cards: Card[] = [];
  private assets!: WrapperAssets;
  private packColors: Texture | null = null;
  private back?: Texture;
  private readonly insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
  /** What the camera frames, animated between the pack and the cards */
  private readonly frame = { ...ON_PACK };
  private readonly body = { ...PACK_BODY };
  /** The size of a pixel on the pack */
  private units = 0.01;
  private readonly tilt = new Vector2();
  private readonly aim = new Vector2();
  private packY = 0;
  /** How far the pack still is from its place when it comes in */
  private readonly entry = { y: 0, turn: 0 };
  private entered = false;
  /** What is being shown: the opening, the last card turning, a film */
  private story?: gsap.core.Timeline;
  /** A big result is being celebrated. The next card ends it. */
  private party?: gsap.core.Timeline;
  private celebrated = false;
  private last = 0;
  private raf = 0;
  private onFrame?: (ms: number) => void;
  /** How much it moves by itself. 0 holds it still. */
  private sway = 1;
  /** The card before is being pulled back */
  private fetching = false;
  /** What the screen needs. While a film is made, the canvas has the size of the film. */
  private readonly screen = { w: 1, h: 1, ratio: 1, insets: { top: 0, bottom: 0, left: 0, right: 0 } };
  private filming = false;

  /** Nothing is in it yet, but the graphics card already learns the effects. Fails without one that
   *  can do this. */
  constructor(
    element: HTMLCanvasElement,
    private readonly onStage: OnStage = () => {},
  ) {
    const studio = new Studio(element);
    this.studio = studio;
    studio.keep(this.shape);
    this.wall = wallOf(studio);
    this.flakes = flakesOf(studio);
    this.dust = dustOf(studio);
    this.wrapper = wrapperOf(studio);
    this.wrapper.group.position.z = 0.2;
    studio.scene.add(this.wall, this.deck, this.wrapper.group, this.flakes, this.dust);
    studio.learn(studio.scene);
    // All cards have the same effect. Learned now, no card has to wait for it.
    studio.learn(new Mesh(this.shape, cardMaterial(studio)));
  }

  /** What the pack looks like. Comes before its cards. */
  wrap(wrapper: WrapperAssets) {
    this.assets = wrapper;
    const { studio, wall } = this;
    const { print, gold } = wrapper.layers();
    const { uPrint, uStamp, uFilm } = this.wrapper.print as Record<string, IUniform>;
    uPrint.value = studio.texture(print, "colors", { once: true });
    uStamp.value = studio.texture(gold, "one number", { once: true });
    uFilm.value = studio.texture(wrapper.film, "one number");
    this.packColors = studio.texture(wrapper.backdrop, "colors", { mip: false });
    const { uColors, uNext } = wall.material.uniforms;
    uColors.value = uNext.value = this.packColors;
  }

  ready() {
    return this.studio.ready();
  }

  addCard(card: CardAssets, last: boolean) {
    const { studio } = this;
    const i = this.cards.length;
    this.back ??= studio.texture(this.assets.backPlate(), "one number", { once: true });
    const mat = cardMaterial(studio);
    mat.uniforms.uBack.value = this.back;
    mat.uniforms.uHolo.value = card.foil ? 1 : 0;
    const spread = [0, 0.016, -0.02, 0.012, -0.01, 0.022, -0.016, 0.008, -0.012, 0.014];
    const rest = { r: spread[i % 10], x: spread[(i * 3) % 10] * 1.6, y: spread[(i * 7) % 10] * 1.4 };
    const group = new Group();
    group.add(new Mesh(this.shape, mat));
    group.position.set(rest.x, rest.y, -i * GAP);
    group.rotation.set(0, last ? Math.PI : 0, rest.r);
    group.visible = false;
    this.deck.add(group);
    this.cards.push({
      group,
      mat,
      rest,
      own: dress(studio, mat, card.layers(), card.rarity),
      colors: studio.texture(card.backdrop, "colors", { mip: false }),
      rarity: card.rarity,
      honor: card.honor,
    });
  }

  changeCard(i: number, card: CardAssets) {
    const old = this.cards[i];
    const { own } = old;
    old.own = dress(this.studio, old.mat, card.layers(), card.rarity);
    own.forEach((texture) => texture.dispose());
    old.rarity = card.rarity;
    if (this.stage === "done" && i === this.index) this.shineLike(old);
  }

  // ── Camera and movement ──

  resize(w: number, h: number, ratio: number, insets?: Partial<Insets>) {
    Object.assign(this.screen, { w, h, ratio });
    Object.assign(this.screen.insets, insets);
    if (this.filming) return;
    this.fill(w, h, ratio, insets);
    if (!this.raf) return;
    // A new size empties the canvas
    this.update(0);
    this.studio.render();
  }

  private fill(w: number, h: number, ratio: number, insets?: Partial<Insets>) {
    this.studio.lookAt(w, h, ratio);
    this.dustFor(h * ratio);
    Object.assign(this.insets, insets);
  }

  /** The size of a speck of dust depends on how many pixels the picture is high. */
  private dustFor(pixels: number) {
    this.dust.material.uniforms.uPixels.value = pixels / (2 * Math.tan((FOV * Math.PI) / 360));
  }

  setInsets(insets: Partial<Insets>) {
    Object.assign(this.screen.insets, insets);
    if (!this.filming) gsap.to(this.insets, { ...insets, duration: 0.8, ease: "power3.inOut", overwrite: true });
  }

  private place() {
    const { w, h, pad } = this.frame;
    const { x: W, y: H } = this.studio.size;
    const freeW = Math.max(W - this.insets.left - this.insets.right, 80);
    const freeH = Math.max(H - this.insets.top - this.insets.bottom, 80);
    this.units = Math.max(h / (freeH * pad), w / (freeW * pad));
    const dist = (H * this.units) / (2 * Math.tan((FOV * Math.PI) / 360));
    this.studio.camera.position.set(
      ((this.insets.right - this.insets.left) / 2) * this.units,
      ((this.insets.top - this.insets.bottom) / 2) * this.units,
      dist,
    );
  }

  point(x: number, y: number) {
    this.aim.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
  }

  private update(dt: number) {
    const { uTime } = this.studio.light;
    const t = (uTime.value += dt);
    this.tilt.lerp(this.aim, 1 - Math.exp(-dt * 7));
    const s = this.sway;
    const ry = Math.sin(t * 0.75) * 0.17 * s + this.tilt.x * 0.42;
    const rx = Math.cos(t * 0.6) * 0.07 * s - this.tilt.y * 0.28;
    const { group } = this.wrapper;
    group.rotation.set(rx, ry + this.entry.turn, Math.sin(t * 0.5) * 0.012 * s);
    group.position.y = this.packY + this.entry.y + Math.sin(t * 0.9) * 0.06 * s;
    const live = this.stage === "done" ? 1.15 : 0.85;
    this.deck.rotation.x += (rx * live - this.deck.rotation.x) * (1 - Math.exp(-dt * 9));
    this.deck.rotation.y += (ry * live - this.deck.rotation.y) * (1 - Math.exp(-dt * 9));
    this.place();
    this.shadow();
  }

  /** The wall sees the outline of whatever floats in front of it. */
  private shadow() {
    const { uBody, uTurn, uSoft } = this.wall.material.uniforms;
    const { w, h, on } = this.body;
    const { group: pack } = this.wrapper;
    const alone = on === 1 && this.index === this.cards.length - 1 ? this.cards[this.index].group : null;
    const { deck } = this;
    const turned = (alone ? alone.rotation.y : 0) + (on ? deck.rotation.y : pack.rotation.y);
    const at = alone?.position;
    uBody.value.set(
      at?.x ?? 0,
      pack.position.y * (1 - on) + (deck.position.y + (at?.y ?? 0)) * on,
      w * Math.max(Math.abs(Math.cos(turned)), 0.02),
      h,
    );
    uTurn.value = alone?.rotation.z ?? 0;
    uSoft.value = 1.25 + (at?.z ?? 0) * 0.5;
  }

  /** Holds still like this, for a picture */
  private pose(x: number, y: number) {
    this.sway = 0;
    this.tilt.set(x, y);
    this.aim.set(x, y);
    this.update(0);
    const { x: rx, y: ry } = this.wrapper.group.rotation;
    this.deck.rotation.set(rx * 1.15, ry * 1.15, 0);
    this.shadow();
  }

  wake(after: number) {
    this.pose(...POSE);
    const { x, y } = this.aim;
    gsap.to(this, {
      sway: 1,
      duration: 2.5,
      delay: after,
      ease: "sine.inOut",
      onStart: () => {
        // Unless somebody has it in their hand already
        if (this.aim.x === x && this.aim.y === y) this.point(0, 0);
      },
    });
  }

  async picture(w: number, h: number, insets: Insets): Promise<HTMLCanvasElement> {
    const { studio, tilt, aim, deck, sway, wall, flakes } = this;
    const { x: W, y: H } = studio.size;
    const before = {
      insets: { ...this.insets },
      tilt: tilt.clone(),
      aim: aim.clone(),
      turned: deck.rotation.clone(),
      flying: flakes.visible,
    };
    // Whatever is still moving is over in the picture
    const { uSweep, uDeep } = this.cards[this.cards.length - 1].mat.uniforms;
    const { uPower, uRays } = wall.material.uniforms;
    const settled: [IUniform, number][] = [
      [studio.light.uRoom, 1],
      [uSweep, 0],
      [uDeep, 1],
      [uPower, BEHIND.power],
      [uRays, BEHIND.rays],
    ];
    const moving = settled.map(([uniform]) => uniform.value);
    settled.forEach(([uniform, value]) => void (uniform.value = value));
    flakes.visible = false;
    studio.lookAt(w, h);
    this.dustFor(h);
    Object.assign(this.insets, insets);
    this.pose(...POSE);
    const drawing = studio.picture(w, h);
    this.sway = sway;
    tilt.copy(before.tilt);
    aim.copy(before.aim);
    deck.rotation.copy(before.turned);
    flakes.visible = before.flying;
    settled.forEach(([uniform], i) => void (uniform.value = moving[i]));
    Object.assign(this.insets, before.insets);
    studio.lookAt(W, H);
    this.dustFor(H * this.screen.ratio);
    this.update(0);
    return drawing;
  }

  start(onFrame?: (ms: number) => void) {
    if (this.studio.gone) return;
    this.stop();
    if (!this.entered && this.stage === "sealed") this.enter();
    this.entered = true;
    this.onFrame = onFrame;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const ms = now - (this.last || now);
      this.last = now;
      this.update(Math.min(ms / 1000, 0.05));
      this.studio.render();
      if (ms) onFrame?.(ms);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.last = 0;
  }

  private go(stage: Stage) {
    this.stage = stage;
    this.onStage(stage, this.index);
  }

  // ── The wrapper ──

  private each(name: "uTear" | "uSweep" | "uGlow"): IUniform[] {
    return this.wrapper.materials.map((m) => m.uniforms[name]);
  }

  private set tear(p: number) {
    for (const uniform of this.each("uTear")) uniform.value = p;
  }
  private get tear(): number {
    return this.each("uTear")[0].value;
  }

  /** The lamps go on, and it rises and turns to the viewer */
  private enter() {
    gsap.fromTo(this.entry, { y: -3.2, turn: -1.3 }, { y: 0, turn: 0, duration: 1.5, ease: "power3.out" });
    gsap.fromTo(this.studio.light.uRoom, { value: 0 }, { value: 1, duration: 1.5, ease: "power1.inOut" });
  }

  hint() {
    if (this.stage !== "sealed" || this.tear > 0.02) return;
    gsap.fromTo(this.each("uSweep"), { value: 0 }, { value: 1, duration: 1.2, ease: "power1.inOut", overwrite: true });
    gsap.to(this, {
      tear: 0.13,
      duration: 0.45,
      delay: 0.25,
      ease: "power2.out",
      yoyo: true,
      repeat: 1,
      overwrite: true,
    });
  }

  stripAt(x: number, y: number): number | null {
    const { camera, size } = this.studio;
    const corner = (cx: number, cy: number) => {
      const p = new Vector3(cx, cy + this.entry.y, 0.2).project(camera);
      return { x: ((p.x + 1) / 2) * size.x, y: ((1 - p.y) / 2) * size.y };
    };
    const [from, to] = [corner(-PACK.w / 2, PACK.h / 2), corner(PACK.w / 2, PACK.h * 0.28)];
    return y >= from.y - 40 && y <= to.y ? (x - from.x) / (to.x - from.x) : null;
  }

  pull(to: number) {
    if (this.stage !== "sealed") return;
    const tear = Math.min(Math.max((to + 0.06) / 1.12, this.tear), 0.97);
    gsap.to(this, { tear, duration: 0.12, overwrite: true });
  }

  letGo(): boolean {
    if (this.stage !== "sealed") return false;
    if (this.tear > 0.45) return true;
    gsap.to(this, { tear: 0, duration: 0.5, ease: "back.out(1.4)", overwrite: true });
    return false;
  }

  private opening(): gsap.core.Timeline {
    const { deck, frame, body, studio } = this;
    const { group: pack, strip } = this.wrapper;
    const { uPower } = this.wall.material.uniforms;
    const { uRoom } = studio.light;
    const cards = this.cards.slice(this.index, this.index + DEEP);
    const tl = gsap.timeline();
    tl.to(this, { tear: 1, duration: 0.2 + 0.6 * (1 - this.tear), ease: "power2.inOut" });
    // The light comes from inside now
    tl.to(uRoom, { value: 0.7, duration: 0.5, ease: "power1.inOut" }, "<");
    tl.to(this.each("uGlow"), { value: 1, duration: 0.45 }, "<0.15");
    tl.to(uPower, { value: 0.5, duration: 0.45, ease: "power2.out" }, "<0.1");
    // The strip flies off
    tl.addLabel("off", ">-0.05");
    tl.to(strip.position, { x: 4.6, z: 2.4, duration: 1.0, ease: "power1.out" }, "off");
    tl.to(strip.position, { y: 1.5, duration: 0.36, ease: "power2.out" }, "off");
    tl.to(strip.position, { y: -13, duration: 0.75, ease: "power2.in" }, "off+=0.36");
    tl.to(strip.rotation, { z: -2.2, y: 2.2, duration: 1.1, ease: "none" }, "off");
    tl.add(this.burst(0, PACK.h * 0.4, 0.1), "off");
    // The cards come up, the wrapper drops away
    tl.addLabel("up", "off+=0.12");
    tl.add(() => cards.forEach(({ group }) => void (group.visible = true)), "up");
    cards.forEach(({ mat }, i) => tl.set(mat.uniforms.uShade, { value: i === 0 ? 1 : 0.7 }, "up"));
    tl.fromTo(deck.position, { y: -0.7 }, { y: 1.55, duration: 0.55, ease: "power3.out" }, "up");
    tl.to(this, { packY: -14, duration: 0.8, ease: "power2.in" }, "up+=0.30");
    tl.to(deck.position, { y: 0, duration: 0.75, ease: "back.out(1.4)" }, "up+=0.80");
    tl.to(frame, { ...ON_CARD, duration: 0.9, ease: "power3.inOut" }, "up+=0.55");
    tl.to(body, { ...CARD_BODY, duration: 0.6, ease: "power2.inOut" }, "up+=0.25");
    tl.to(uRoom, { value: 1, duration: 0.8, ease: "power1.inOut" }, "up+=0.4");
    tl.to(uPower, { value: 0, duration: 0.9 }, "up+=0.8");
    tl.set(pack, { visible: false }, "up+=1.15");
    return tl;
  }

  /** Tears the strip off, throws it away and brings the cards out. */
  open() {
    if (this.stage !== "sealed") return;
    this.go("tearing");
    gsap.killTweensOf(this);
    this.story = this.opening();
    this.story.add(() => {
      const only = this.cards.length === 1;
      this.go(only ? "last" : "cards");
      this.show(this.index);
      if (!only) this.sweep(this.index);
    }, "up+=1.05");
  }

  /** Ends whatever is moving */
  private still() {
    this.story?.kill();
    this.party?.kill();
    const { uPower, uRays, uMix } = this.wall.material.uniforms;
    const { strip } = this.wrapper;
    gsap.killTweensOf([
      this,
      this.entry,
      this.frame,
      this.body,
      this.deck.position,
      strip.position,
      strip.rotation,
      uPower,
      uRays,
      uMix,
      this.studio.light.uRoom,
      this.flakes.material.uniforms.uT,
      ...this.each("uSweep"),
      ...this.each("uGlow"),
    ]);
    for (const { group, mat } of this.cards) {
      const { uSweep, uShade, uBend, uDeep } = mat.uniforms;
      gsap.killTweensOf([group.position, group.rotation, group.scale, uSweep, uShade, uBend, uDeep]);
    }
  }

  /** Every card face up in its place in the stack, only the last one face down */
  private stack() {
    this.cards.forEach(({ group, mat, rest }, i) => {
      group.visible = false;
      group.position.set(rest.x, rest.y, -Math.max(i - this.index, 0) * GAP);
      group.rotation.set(0, i === this.cards.length - 1 ? Math.PI : 0, rest.r);
      group.scale.set(1, 1, 1);
      const { uSweep, uShade, uBend, uDeep } = mat.uniforms;
      uSweep.value = uBend.value = 0;
      uShade.value = uDeep.value = 1;
    });
  }

  private putBack(index: number) {
    this.still();
    this.index = index;
    this.stack();
    const { group, strip } = this.wrapper;
    group.visible = true;
    this.packY = this.entry.y = this.entry.turn = 0;
    strip.position.set(0, 0, 0);
    strip.rotation.set(0, 0, 0);
    this.deck.position.y = 0;
    this.flakes.visible = false;
    for (const uniform of [...this.each("uTear"), ...this.each("uGlow"), ...this.each("uSweep")]) uniform.value = 0;
    Object.assign(this.frame, ON_PACK);
    Object.assign(this.body, PACK_BODY);
    this.studio.light.uRoom.value = 1;
    const wall = this.wall.material.uniforms;
    wall.uColors.value = wall.uNext.value = this.packColors;
    wall.uMix.value = wall.uPower.value = wall.uRays.value = 0;
    this.lightLike({});
  }

  seal() {
    this.leaveFilm();
    this.putBack(0);
    this.celebrated = false;
    this.go("sealed");
  }

  // ── The cards ──

  /** A light that passes over the card */
  private sweep(i: number, delay = 0) {
    const u = this.cards[i]?.mat.uniforms.uSweep;
    if (u) gsap.fromTo(u, { value: 0 }, { value: 1, duration: 1.15, delay, ease: "power1.inOut", overwrite: true });
  }

  /** The layers of the card move apart, and it opens like a window */
  private unfold(i: number) {
    const u = this.cards[i]?.mat.uniforms.uDeep;
    if (u) gsap.fromTo(u, { value: 0 }, { value: 1, duration: 1.2, delay: 0.1, ease: "back.out(2)", overwrite: true });
  }

  private burst(x: number, y: number, z: number, count = FLAKES.some, tint?: Rgb): gsap.core.Tween {
    const { flakes } = this;
    return gsap.fromTo(
      flakes.material.uniforms.uT,
      { value: 0 },
      {
        value: 2.8,
        duration: 2.8,
        ease: "none",
        immediateRender: false,
        onStart: () => {
          flakes.position.set(x, y, z);
          flakes.geometry.instanceCount = count;
          const { uTint, uTinted } = flakes.material.uniforms;
          if (tint) uTint.value.set(...tint);
          uTinted.value = tint ? 0.5 : 0;
          flakes.visible = true;
        },
        onComplete: () => void (flakes.visible = false),
      },
    );
  }

  /** The wall takes the colors of the card on top, and a rare one brings its light along */
  private show(i: number) {
    const { colors, rarity, honor } = this.cards[i];
    const { uMix, uColors, uNext, uPower, uRays } = this.wall.material.uniforms;
    const { uRoom } = this.studio.light;
    if (this.party?.isActive()) {
      // Not everybody waits until it's over
      this.party.kill();
      gsap.to(uRoom, { value: 1, duration: 0.4 });
      for (const { honor, mat } of this.cards) if (honor) mat.uniforms.uSweep.value = 0;
    }
    gsap.killTweensOf(uMix);
    if (uMix.value > 0.5) uColors.value = uNext.value;
    uNext.value = colors;
    uMix.value = 0;
    gsap.to(uMix, { value: 1, duration: 0.7, ease: "power1.inOut" });
    gsap.killTweensOf([uPower, uRays]);
    if (honor && !this.celebrated) {
      this.celebrated = true;
      this.party = this.celebration(this.cards[i], honor);
      return;
    }
    if (i < this.cards.length - 1) this.unfold(i);
    const bright = i < this.cards.length - 1 && ["Majestic", "Legendary", "Fabled"].includes(rarity ?? "");
    if (honor) {
      this.lightLike({ honor });
      gsap.to(uPower, { value: BEHIND.power, duration: 0.6 });
      gsap.to(uRays, { value: BEHIND.rays, duration: 0.6 });
    } else if (bright) {
      this.lightLike({ rarity });
      gsap
        .timeline()
        .to(uPower, { value: 1.1, duration: 0.25, ease: "power2.out" })
        .to(uRays, { value: 0.6, duration: 0.25 }, "<")
        .to(uPower, { value: 0.3, duration: 1.3 })
        .to(uRays, { value: 0.14, duration: 1.3 }, "<");
    } else gsap.to([uPower, uRays], { value: 0, duration: 0.5 });
  }

  /** The first look at a big result. The lamps go down, light in the color of the event comes from
   *  behind the card, and gold leaf flies: the bigger the result, the more of everything. */
  private celebration({ group, mat, rest }: Card, { color, size, won }: Honor): gsap.core.Timeline {
    const { uPower, uRays } = this.wall.material.uniforms;
    const { uRoom } = this.studio.light;
    const { uDeep, uSweep } = mat.uniforms;
    const more = (from: number, to: number) => from + (to - from) * size;
    gsap.killTweensOf([group.position, uDeep, uSweep, uRoom]);
    uSweep.value = 0;
    uDeep.value = 0;
    this.lightLike({ honor: { color, size, won } });
    const tl = gsap.timeline();
    tl.to(uRoom, { value: 0.1, duration: 0.45, ease: "power2.out" }, 0);
    tl.to(group.position, { x: 0, y: 0, z: more(0.7, 1.5), duration: 0.7, ease: "power2.inOut" }, 0);
    tl.to(uPower, { value: 0.7, duration: 0.55, ease: "power2.in" }, 0.1);
    tl.to(uRays, { value: 0.5, duration: 0.55, ease: "power2.in" }, 0.1);
    tl.addLabel("now", more(0.6, 0.85));
    tl.to(uRoom, { value: more(1.2, 1.5), duration: 0.22, ease: "power2.out" }, "now");
    tl.to(uPower, { value: more(1.5, 2.6), duration: 0.2, ease: "power2.out" }, "now");
    tl.to(uRays, { value: more(1.1, 2.1), duration: 0.25, ease: "power2.out" }, "now");
    // A win is all gold
    const leaf = Math.round(more(90, won ? FLAKES.most : 200));
    tl.add(() => void this.burst(0, 1.7, 1.6, leaf, won ? undefined : deep(color)), "now");
    tl.to(uDeep, { value: 1, duration: 1.3, ease: "back.out(2.2)" }, "now");
    tl.fromTo(
      uSweep,
      { value: 0 },
      { value: 1, duration: 1.3, ease: "power1.inOut", immediateRender: false },
      "now+=0.15",
    );
    tl.to(group.position, { x: rest.x, y: rest.y, z: 0, duration: 1.1, ease: "power2.inOut" }, "now+=0.35");
    tl.to(uRoom, { value: 1, duration: 1.2, ease: "power1.inOut" }, "now+=0.3");
    tl.to(uPower, { value: BEHIND.power, duration: more(1.4, 2.4), ease: "power1.inOut" }, "now+=0.35");
    tl.to(uRays, { value: BEHIND.rays, duration: more(1.4, 2.4), ease: "power1.inOut" }, "now+=0.35");
    return tl;
  }

  drag(pixels: number) {
    if (this.stage !== "cards" && this.stage !== "last") return;
    const x = pixels * this.units;
    const before = this.cards[this.index - 1];
    if (before && (x > 0 || this.fetching)) {
      // To the right, the card before comes back with the finger
      this.fetching = x > 0;
      const { group, mat } = before;
      const { camera, size } = this.studio;
      gsap.killTweensOf([group.position, group.rotation, mat.uniforms.uBend]);
      group.visible = this.fetching;
      group.position.set(camera.position.x - (size.x * this.units + CARD.w) / 2 + x, 0.1, 0.8);
      group.rotation.set(0, 0.16, 0.07);
      mat.uniforms.uBend.value = 0;
    }
    // A card that can't leave this way only gives a little
    const { group, rest } = this.cards[this.index];
    const own = this.stage === "cards" && x < 0 ? x : x * 0.18;
    gsap.killTweensOf([group.position, group.rotation]);
    group.position.set(rest.x + own, rest.y - Math.abs(own) * 0.05, x < 0 ? Math.min(-own * 0.3, 0.8) : 0);
    group.rotation.set(0, this.lying + own * 0.05, rest.r * 0.3 - own * 0.045);
  }

  release() {
    if (this.stage !== "cards" && this.stage !== "last") return;
    const { group, rest } = this.cards[this.index];
    gsap.to(group.position, { x: rest.x, y: rest.y, z: 0, duration: 0.45, ease: "back.out(1.6)", overwrite: true });
    gsap.to(group.rotation, { y: this.lying, z: rest.r * 0.3, duration: 0.45, ease: "back.out(1.6)", overwrite: true });
    if (this.fetching) this.away(this.cards[this.index - 1], 0.3);
  }

  /** The last card lies face down */
  private get lying(): number {
    return this.stage === "last" ? Math.PI : 0;
  }

  private away({ group, mat }: Card, duration: number) {
    this.fetching = false;
    gsap.killTweensOf([group.position, group.rotation, mat.uniforms.uBend]);
    gsap.to(group.position, {
      x: -8.5,
      y: 0.9,
      z: 1.8,
      duration,
      ease: "power2.in",
      onComplete: () => void (group.visible = false),
    });
    gsap.to(group.rotation, { z: 0.42, y: -0.5, duration, ease: "power2.in" });
  }

  /** The top card flies away to the left */
  next() {
    if (this.stage !== "cards") return;
    const top = this.cards[this.index];
    this.away(top, 0.5);
    gsap.fromTo(top.mat.uniforms.uBend, { value: 0 }, { value: 0.045, duration: 0.25, ease: "power1.out" });
    this.index++;
    this.settle();
    const last = this.index === this.cards.length - 1;
    if (!last) this.sweep(this.index, 0.14);
    this.show(this.index);
    this.go(last ? "last" : "cards");
  }

  prev() {
    if (this.index === 0 || (this.stage !== "cards" && this.stage !== "last")) return;
    this.index--;
    this.fetching = false;
    const { group, mat, rest } = this.cards[this.index];
    gsap.killTweensOf([group.position, group.rotation, mat.uniforms.uBend]);
    group.visible = true;
    gsap.to(group.position, { x: rest.x, y: rest.y, z: 0, duration: 0.45, ease: "power3.out" });
    gsap.to(group.rotation, { z: rest.r * 0.3, y: 0, duration: 0.45, ease: "power3.out" });
    gsap.to(mat.uniforms.uBend, { value: 0, duration: 0.3 });
    this.settle();
    this.show(this.index);
    this.go("cards");
  }

  /** The rest of the stack moves up by one */
  private settle() {
    this.cards.forEach(({ group, mat, rest }, i) => {
      const depth = i - this.index;
      if (depth < 0) return;
      group.visible = depth < DEEP;
      gsap.to(group.position, { x: rest.x, y: rest.y, z: -depth * GAP, duration: 0.3, overwrite: true });
      gsap.to(mat.uniforms.uShade, { value: depth === 0 ? 1 : 0.7, duration: 0.3, overwrite: true });
      if (depth === 0) {
        gsap.fromTo(
          group.scale,
          { x: 0.965, y: 0.965 },
          { x: 1, y: 1, duration: 0.55, ease: "back.out(2.4)", overwrite: true },
        );
        gsap.to(group.rotation, { z: rest.r * 0.3, duration: 0.4 });
      }
    });
  }

  private turning(): gsap.core.Timeline {
    const card = this.cards[this.cards.length - 1];
    const { group, mat } = card;
    const { uPower, uRays } = this.wall.material.uniforms;
    const { uRoom } = this.studio.light;
    const { uDeep, uSweep } = mat.uniforms;
    const tl = gsap.timeline();
    tl.add(() => {
      this.lightLike(card);
      uDeep.value = 0;
    });
    // The lamps go out while it rises. What's left comes from behind it.
    tl.to(uRoom, { value: 0.07, duration: 0.8, ease: "power2.inOut" }, 0);
    tl.to(group.position, { z: 1.9, duration: 0.95, ease: "power2.inOut" }, 0);
    tl.to(uPower, { value: 0.8, duration: 0.85, ease: "power2.in" }, 0.1);
    tl.to(uRays, { value: 0.6, duration: 0.85, ease: "power2.in" }, 0.15);
    // It turns, slowly at first, until only the gilt edge is there
    tl.to(group.rotation, { y: Math.PI * 0.53, z: 0, duration: 0.75, ease: "power2.in" }, 0.35);
    tl.addLabel("turn", 1.1);
    tl.to(uRoom, { value: 1.45, duration: 0.3, ease: "power2.out" }, "turn-=0.06");
    tl.to(group.rotation, { y: 0, duration: 1.15, ease: "back.out(1.25)" }, "turn");
    tl.to(uPower, { value: 2.2, duration: 0.2, ease: "power2.out" }, "turn+=0.05");
    tl.to(uRays, { value: 1.7, duration: 0.25, ease: "power2.out" }, "turn+=0.05");
    tl.add(this.burst(0, -0.4, -0.5), "turn+=0.1");
    tl.to(uDeep, { value: 1, duration: 1.3, ease: "back.out(2.2)" }, "turn+=0.3");
    tl.to(group.position, { x: 0, y: 0, z: 0, duration: 0.95, ease: "power2.inOut" }, "turn+=0.4");
    tl.fromTo(
      uSweep,
      { value: 0 },
      { value: 1, duration: 1.3, ease: "power1.inOut", immediateRender: false },
      "turn+=0.55",
    );
    tl.to(uRoom, { value: 1, duration: 1.4, ease: "power1.inOut" }, "turn+=0.4");
    tl.to(uPower, { value: BEHIND.power, duration: 1.6, ease: "power1.inOut" }, "turn+=0.45");
    tl.to(uRays, { value: BEHIND.rays, duration: 1.6, ease: "power1.inOut" }, "turn+=0.45");
    return tl;
  }

  /** The color of the light behind a card */
  private lightLike({ rarity, honor }: Pick<Card, "rarity" | "honor">) {
    const { uColor, uPrism, uWarm } = this.wall.material.uniforms;
    uColor.value.set(...(honor ? deep(honor.color) : rarity ? LIGHT[rarity] : LAMP));
    uWarm.value = honor ? 0.06 : 0.3;
    uPrism.value = !honor && rarity === "Fabled" ? 0.8 : 0;
  }

  /** The light behind a foil that lies face up */
  private shineLike(card: Card) {
    const { uPower, uRays } = this.wall.material.uniforms;
    this.lightLike(card);
    uPower.value = BEHIND.power;
    uRays.value = BEHIND.rays;
  }

  reveal() {
    if (this.stage !== "last") return;
    this.go("turning");
    const { uPower, uRays } = this.wall.material.uniforms;
    gsap.killTweensOf([uPower, uRays]);
    this.story = this.turning();
    this.story.add(() => this.go("done"), "turn+=1.05");
  }

  /** Without the way there. The last card is face up then. */
  skipTo(i: number) {
    this.putBack(i);
    const last = i === this.cards.length - 1;
    this.wrapper.group.visible = false;
    Object.assign(this.frame, ON_CARD);
    Object.assign(this.body, CARD_BODY);
    this.cards.forEach(({ group }, k) => void (group.visible = k >= i && k < i + DEEP));
    const { group, honor, colors } = this.cards[i];
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    const wall = this.wall.material.uniforms;
    wall.uColors.value = wall.uNext.value = colors;
    if (last || honor) this.shineLike(this.cards[i]);
    if (honor) this.celebrated = true;
    this.go(last ? "done" : "cards");
  }

  /** The canvas belongs to the screen again. False if it already did. */
  private leaveFilm(): boolean {
    if (!this.filming || this.studio.gone) return false;
    this.filming = false;
    const { w, h, ratio, insets } = this.screen;
    this.fill(w, h, ratio, insets);
    this.point(0, 0);
    this.start(this.onFrame);
    return true;
  }

  film(w: number, h: number, insets: Insets): Film {
    const last = this.cards.length - 1;
    this.stop();
    this.filming = true;
    gsap.killTweensOf(this.insets);
    this.putBack(last);
    this.fill(w, h, 1, insets);
    this.point(0, 0);
    this.tilt.set(0, 0);
    this.studio.light.uTime.value = 0;
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(this.each("uSweep"), { value: 0 }, { value: 1, duration: 0.9, ease: "power1.inOut" }, 0.1);
    const opening = this.opening();
    tl.add(opening, 0.75);
    const falls = 0.75 + opening.labels.up + 0.3;
    const turning = this.turning();
    const turns = 0.75 + opening.labels.up + 1.1;
    tl.add(turning, turns);
    const end = turns + turning.labels.turn + 1.05;
    tl.add(() => void (this.stage = "done"), end);
    this.story = tl;
    const canvas = this.studio.renderer.domElement;
    let now = 0;
    return {
      duration: end + FILM_END,
      at: (seconds) => {
        if (!this.filming) return canvas;
        tl.time(Math.min(seconds, tl.duration()));
        // At the end, the card turns in the light
        const t = Math.max(seconds - end, 0);
        this.point(Math.sin(t * 2.1) * -0.75, Math.sin(t * 1.3) * 0.3);
        this.update(seconds - now);
        this.studio.render();
        now = seconds;
        return canvas;
      },
      line: (seconds) => gsap.utils.clamp(0, 1, Math.max(1 - (seconds - falls) / 0.3, 1 + (seconds - end) / 0.5)),
      end: () => {
        if (this.leaveFilm()) this.skipTo(last);
      },
    };
  }

  dispose() {
    this.stop();
    this.still();
    gsap.killTweensOf(this.insets);
    this.studio.dispose();
  }
}
