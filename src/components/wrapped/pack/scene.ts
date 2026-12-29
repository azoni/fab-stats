import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  type Object3D,
  type Texture,
} from "three";
import { gsap } from "gsap";
import type { Rarity } from "@/lib/wrapped-cards";
import {
  BACKDROP_FRAGMENT,
  BACKDROP_VERTEX,
  CARD_FRAGMENT,
  CARD_VERTEX,
  CREASE_FRAGMENT,
  ETCH_FRAGMENT,
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  PACK_FRAGMENT,
  PACK_VERTEX,
  SCREEN_VERTEX,
  SLOPE_FRAGMENT,
  SPECK_FRAGMENT,
  SPECK_VERTEX,
} from "./shaders";
import type { CardAssets, Film, Insets, OnStage, PackView, Stage, WrapperAssets } from "./view";

interface Card {
  /** Its place in the stack */
  group: Group;
  mat: ShaderMaterial;
  rest: { r: number; x: number; y: number };
  backdrop: Texture;
  rarity?: Rarity;
}

const FOV = 26;
const CARD = { w: 5, h: 7 };
const PACK = { w: 5.6, h: 9.184 };
/** From one card of the stack to the next */
const GAP = 0.04;
/** How many cards of the stack are drawn: the ones further down can't be seen */
const DEEP = 3;
/** The camera on the wrapper and on a card */
const ON_PACK = { w: PACK.w, h: PACK.h, pad: 0.86 };
const ON_CARD = { w: CARD.w, h: CARD.h, pad: 0.92 };
/** How long a film stays on the year card */
const FILM_END = 3.2;

const LIGHT: Record<Rarity, [number, number, number]> = {
  Rare: [0.3, 0.55, 1],
  "Super Rare": [0.62, 0.36, 1],
  Majestic: [1, 0.26, 0.2],
  Legendary: [1, 0.64, 0.22],
  Fabled: [1, 0.95, 0.9],
};
const GOLD: [number, number, number] = [1, 0.72, 0.34];

/** The shape of the metal, worked out once: how high it is, and from that how steep */
interface Relief {
  w: number;
  h: number;
  /** Works out the heights */
  shader: string;
  /** How many pixels away, to both sides, the heights are that get compared */
  step: [number, number];
  gain: [number, number];
  /** Holds the steepest places back */
  limit: number;
}
const CREASES: Relief = { w: 560, h: 918, shader: CREASE_FRAGMENT, step: [1, 2], gain: [61.6, 30.8], limit: 0 };
const ETCHING: Relief = { w: 500, h: 700, shader: ETCH_FRAGMENT, step: [2, 3], gain: [3.86, 3.61], limit: 1.1 };

/** An effect that takes longer than this is waited for in the ordinary way */
const PATIENCE_MS = 4000;

/** What the graphics card handed over, from the bottom row up, as a drawing */
function drawingOf(pixels: Uint8Array, w: number, h: number): HTMLCanvasElement {
  const drawing = document.createElement("canvas");
  drawing.width = w;
  drawing.height = h;
  // Stays out of the graphics card: fetching it from there again would take as long as the first time
  const ctx = drawing.getContext("2d", { willReadFrequently: true })!;
  const image = ctx.createImageData(w, h);
  const from = new Uint32Array(pixels.buffer);
  const to = new Uint32Array(image.data.buffer);
  for (let y = 0; y < h; y++) to.set(from.subarray((h - 1 - y) * w, (h - y) * w), y * w);
  const SOLID = 0xff000000;
  for (let i = 0; i < to.length; i++) to[i] |= SOLID;
  ctx.putImageData(image, 0, 0);
  return drawing;
}

/**
 * The booster pack in three dimensions: a sealed wrapper that tears open, a stack of cards, and a
 * cold foil card that turns over. Everything on the cards is drawn before, by `drawCard`.
 */
export class PackScene implements PackView {
  stage: Stage = "sealed";
  index = 0;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  private readonly pack = new Group();
  private readonly deck = new Group();
  private readonly cards: Card[] = [];
  private readonly backdrop: ShaderMaterial;
  private readonly glow: ShaderMaterial;
  private readonly specks: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly packMats: ShaderMaterial[] = [];
  private readonly strip: Mesh;
  /** The color of the wrapper */
  private readonly tint = new Vector3();
  private wrapper!: WrapperAssets;
  private packArt: Texture | null = null;
  private back?: { front: Texture; foil: Texture };
  private readonly textures: Texture[] = [];
  private readonly baked: WebGLRenderTarget[] = [];
  private readonly geometries: PlaneGeometry[] = [];
  /** Effects the graphics card is still learning */
  private readonly learning: Promise<void>[] = [];
  private readonly size = new Vector2(1, 1);
  private readonly insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 };
  /** What the camera frames, animated between the pack and the cards */
  private readonly frame = { ...ON_PACK };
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
  private clock = 0;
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
  private gone = false;

  /** Nothing is in it yet, but the graphics card already learns the effects. Fails without one that
   *  can do this. */
  constructor(
    element: HTMLCanvasElement,
    private readonly onStage: OnStage = () => {},
  ) {
    this.renderer = new WebGLRenderer({
      canvas: element,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: true,
    });
    // The shaders write the colors as they are. This way the same ones do for the screen and for pictures.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(0x080604, 1);
    // Without one of the effects there is nothing to see. Whoever shows the pack hears that the
    // graphics card is gone, and draws it flat.
    this.renderer.debug.onShaderError = () => this.renderer.forceContextLoss();

    this.backdrop = new ShaderMaterial({
      vertexShader: BACKDROP_VERTEX,
      fragmentShader: BACKDROP_FRAGMENT,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uArt: { value: null },
        uNext: { value: null },
        uMix: { value: 0 },
        uCover: { value: new Vector2(1, 1) },
        uShift: { value: new Vector2() },
        uLight: { value: 1 },
        uTint: { value: this.tint },
      },
    });
    const wall = new Mesh(this.plane(2, 2), this.backdrop);
    wall.frustumCulled = false;
    wall.renderOrder = -10;
    this.scene.add(wall);

    this.glow = new ShaderMaterial({
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uPower: { value: 0 },
        uRays: { value: 0 },
        uPrism: { value: 0 },
        uTime: { value: 0 },
        uColor: { value: new Vector3(...GOLD) },
      },
    });
    const glow = new Mesh(this.plane(24, 24), this.glow);
    glow.position.z = -1.6;
    glow.renderOrder = -5;
    this.scene.add(glow);

    this.scene.add(this.deck);
    this.strip = this.buildPack();
    this.specks = this.buildSpecks();
    this.scene.add(this.specks);
    this.learn(this.scene);
    // All cards have the same effect. Learned now, no card has to wait for it.
    this.learn(new Mesh(this.plane(1, 1), this.cardMaterial({})));
  }

  /** What the pack looks like. Comes before its cards. */
  wrap(wrapper: WrapperAssets) {
    this.wrapper = wrapper;
    const { r, g, b } = new Color().setStyle(wrapper.tint, "");
    this.tint.set(r, g, b);
    const bits = this.specks.geometry.getAttribute("aColor");
    for (let i = 0; i < bits.count; i += 4)
      bits.setXYZ(i, ...([r, g, b].map((c) => c + (1 - c) * 0.35) as [number, number, number]));
    const room = this.backdrop.uniforms;
    this.packArt = room.uArt.value = room.uNext.value = this.texture(wrapper.backdrop, false);
    const [front, foil] = [this.texture(wrapper.front), this.texture(wrapper.foil)];
    for (const { uniforms } of this.packMats) {
      uniforms.uFront.value = front;
      uniforms.uFoil.value = foil;
    }
  }

  /** The graphics card learns the effects of these things beside everything else. Otherwise the page
   *  would stand still for it when they are drawn for the first time. */
  private learn(what: Object3D, then?: () => void) {
    this.learning.push(
      Promise.race([
        this.renderer.compileAsync(what, this.camera, this.scene),
        new Promise((resolve) => setTimeout(resolve, PATIENCE_MS)),
      ]).then(() => {
        if (!this.gone) then?.();
      }),
    );
  }

  async ready() {
    await Promise.all(this.learning);
  }

  private plane(w: number, h: number, sx = 1, sy = 1): PlaneGeometry {
    const g = new PlaneGeometry(w, h, sx, sy);
    this.geometries.push(g);
    return g;
  }

  private texture(drawing: HTMLCanvasElement, mip = true): CanvasTexture {
    const t = new CanvasTexture(drawing);
    t.generateMipmaps = mip;
    t.minFilter = mip ? LinearMipmapLinearFilter : LinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = mip ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 1;
    // Hand it to the graphics card right away, so no frame has to wait for it later
    this.renderer.initTexture(t);
    this.textures.push(t);
    return t;
  }

  /** The texture is there right away. It's filled as soon as the graphics card knows how. */
  private relief({ w, h, shader, step, gain, limit }: Relief, front: Texture | null = null): Texture {
    const heights = new WebGLRenderTarget(w, h, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false,
    });
    const slopes = new WebGLRenderTarget(w, h, {
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      depthBuffer: false,
    });
    this.baked.push(heights, slopes);
    const draw = (fragmentShader: string, uniforms: ShaderMaterial["uniforms"]) => {
      const mat = new ShaderMaterial({ vertexShader: SCREEN_VERTEX, fragmentShader, uniforms, depthTest: false });
      const quad = new Mesh(this.plane(2, 2), mat);
      quad.frustumCulled = false;
      return quad;
    };
    const first = draw(shader, { uFront: { value: front } });
    const second = draw(SLOPE_FRAGMENT, {
      uHeights: { value: heights.texture },
      uStep: { value: new Vector2(step[0] / w, step[1] / h) },
      uGain: { value: new Vector2(...gain) },
      uLimit: { value: limit },
    });
    this.learn(new Group().add(first, second), () => {
      this.renderer.setRenderTarget(heights);
      this.renderer.render(first, this.camera);
      this.renderer.setRenderTarget(slopes);
      this.renderer.render(second, this.camera);
      this.renderer.setRenderTarget(null);
      first.material.dispose();
      second.material.dispose();
      heights.dispose();
    });
    return slopes.texture;
  }

  private buildPack(): Mesh {
    const crease = this.relief(CREASES);
    const geometry = this.plane(PACK.w, PACK.h, 72, 48);
    const meshes = [0, 1].map((strip) => {
      const mat = new ShaderMaterial({
        vertexShader: PACK_VERTEX,
        fragmentShader: PACK_FRAGMENT,
        side: DoubleSide,
        transparent: true,
        uniforms: {
          uFront: { value: null },
          uFoil: { value: null },
          uCrease: { value: crease },
          uTear: { value: 0 },
          uStrip: { value: strip },
          uPuff: { value: 1 },
          uSweep: { value: 0 },
          uAlpha: { value: 1 },
          uGlow: { value: 0 },
          uTint: { value: this.tint },
        },
      });
      const mesh = new Mesh(geometry, mat);
      mesh.renderOrder = 30 + strip;
      mesh.frustumCulled = false;
      this.packMats.push(mat);
      this.pack.add(mesh);
      return mesh;
    });
    this.pack.position.z = 0.2;
    this.scene.add(this.pack);
    return meshes[1];
  }

  private cardMaterial({ front, foil, etch }: { front?: Texture; foil?: Texture; etch?: Texture }): ShaderMaterial {
    return new ShaderMaterial({
      vertexShader: CARD_VERTEX,
      fragmentShader: CARD_FRAGMENT,
      side: DoubleSide,
      transparent: true,
      uniforms: {
        uFront: { value: front ?? null },
        uFrontFoil: { value: foil ?? null },
        uEtch: { value: etch ?? null },
        uBack: { value: this.back?.front ?? null },
        uBackFoil: { value: this.back?.foil ?? null },
        uHolo: { value: etch ? 1 : 0 },
        uSweep: { value: 0 },
        uShade: { value: 1 },
        uAlpha: { value: 1 },
        uBend: { value: 0 },
      },
    });
  }

  addCard(card: CardAssets, last: boolean) {
    const i = this.cards.length;
    if (!this.back) {
      const { front, foil } = this.wrapper.back();
      this.back = { front: this.texture(front), foil: this.texture(foil) };
    }
    const front = this.texture(card.front);
    const mat = this.cardMaterial({
      front,
      foil: this.texture(card.foil),
      etch: last ? this.relief(ETCHING, front) : undefined,
    });
    const spread = [0, 0.016, -0.02, 0.012, -0.01, 0.022, -0.016, 0.008, -0.012, 0.014];
    const rest = { r: spread[i % 10], x: spread[(i * 3) % 10] * 1.6, y: spread[(i * 7) % 10] * 1.4 };
    const group = new Group();
    const mesh = new Mesh(this.plane(CARD.w, CARD.h, 16, 1), mat);
    mesh.renderOrder = i;
    group.add(mesh);
    group.position.set(rest.x, rest.y, -i * GAP);
    group.rotation.set(0, last ? Math.PI : 0, rest.r);
    group.visible = false;
    this.deck.add(group);
    this.cards.push({ group, mat, rest, backdrop: this.texture(card.backdrop, false), rarity: card.rarity });
  }

  changeCard(i: number, card: CardAssets) {
    const { uFront, uFrontFoil } = this.cards[i].mat.uniforms;
    for (const old of [uFront, uFrontFoil]) old.value.dispose();
    uFront.value = this.texture(card.front);
    uFrontFoil.value = this.texture(card.foil);
    this.cards[i].rarity = card.rarity;
    if (this.stage === "done" && i === this.index) this.shineLike(card.rarity);
  }

  private buildSpecks() {
    const n = 110;
    const geometry = new InstancedBufferGeometry();
    const quad = this.plane(1, 1);
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.instanceCount = n;
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const from = new Float32Array(n * 3);
    const speed = new Float32Array(n * 3);
    const spin = new Float32Array(n * 3);
    const color = new Float32Array(n * 3);
    const size = new Float32Array(n);
    // One in four gets the color of the wrapper later
    const colors = ["#ffcf73", "#ffe9b8", "#e4e4ea"].map((c) => new Color().setStyle(c, ""));
    for (let i = 0; i < n; i++) {
      const a = (rnd() - 0.5) * 2.4;
      const v = 5 + rnd() * 8.5;
      from.set([(rnd() - 0.5) * 4.6, (rnd() - 0.5) * 0.4, 0.4 + rnd() * 0.5], i * 3);
      speed.set([Math.sin(a) * v * 0.75, Math.cos(a) * v * 0.92, (rnd() - 0.8) * 5], i * 3);
      spin.set([(rnd() - 0.5) * 9, (rnd() - 0.5) * 9, (rnd() - 0.5) * 7], i * 3);
      const c = colors[Math.floor(rnd() * colors.length)];
      color.set([c.r, c.g, c.b], i * 3);
      size[i] = 0.045 + rnd() * 0.085;
    }
    geometry.setAttribute("aFrom", new InstancedBufferAttribute(from, 3));
    geometry.setAttribute("aSpeed", new InstancedBufferAttribute(speed, 3));
    geometry.setAttribute("aSpin", new InstancedBufferAttribute(spin, 3));
    geometry.setAttribute("aColor", new InstancedBufferAttribute(color, 3));
    geometry.setAttribute("aSize", new InstancedBufferAttribute(size, 1));
    const mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: SPECK_VERTEX,
        fragmentShader: SPECK_FRAGMENT,
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { uT: { value: 0 } },
      }),
    );
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 40;
    return mesh;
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
    this.render();
  }

  private fill(w: number, h: number, ratio: number, insets?: Partial<Insets>) {
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.lookAt(w, h, insets);
  }

  private lookAt(w: number, h: number, insets?: Partial<Insets>) {
    this.size.set(w, h);
    Object.assign(this.insets, insets);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const a = w / h;
    this.backdrop.uniforms.uCover.value.set(a > 1 ? 0.9 : 0.9 * a, a > 1 ? 0.9 / a : 0.9);
  }

  setInsets(insets: Partial<Insets>) {
    Object.assign(this.screen.insets, insets);
    if (!this.filming) gsap.to(this.insets, { ...insets, duration: 0.8, ease: "power3.inOut", overwrite: true });
  }

  private place() {
    const { w, h, pad } = this.frame;
    const { x: W, y: H } = this.size;
    const freeW = Math.max(W - this.insets.left - this.insets.right, 80);
    const freeH = Math.max(H - this.insets.top - this.insets.bottom, 80);
    this.units = Math.max(h / (freeH * pad), w / (freeW * pad));
    const dist = (H * this.units) / (2 * Math.tan((FOV * Math.PI) / 360));
    this.camera.position.set(
      ((this.insets.right - this.insets.left) / 2) * this.units,
      ((this.insets.top - this.insets.bottom) / 2) * this.units,
      dist,
    );
  }

  point(x: number, y: number) {
    this.aim.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
  }

  private update(dt: number) {
    this.clock += dt;
    const t = this.clock;
    this.tilt.lerp(this.aim, 1 - Math.exp(-dt * 7));
    const s = this.sway;
    const ry = Math.sin(t * 0.75) * 0.17 * s + this.tilt.x * 0.42;
    const rx = Math.cos(t * 0.6) * 0.06 * s - this.tilt.y * 0.26;
    this.pack.rotation.set(rx, ry + this.entry.turn, Math.sin(t * 0.5) * 0.012 * s);
    this.pack.position.y = this.packY + this.entry.y + Math.sin(t * 0.9) * 0.06 * s;
    const live = this.stage === "done" ? 1.2 : 0.6;
    this.deck.rotation.x += (rx * live - this.deck.rotation.x) * (1 - Math.exp(-dt * 9));
    this.deck.rotation.y += (ry * live - this.deck.rotation.y) * (1 - Math.exp(-dt * 9));
    this.backdrop.uniforms.uShift.value.set(-this.tilt.x * 0.012 + Math.sin(t * 0.11) * 0.008, this.tilt.y * 0.01);
    this.glow.uniforms.uTime.value = t;
    this.place();
  }

  /** Holds still like this, for a picture */
  private pose(x: number, y: number) {
    this.sway = 0;
    this.tilt.set(x, y);
    this.aim.set(x, y);
    this.update(0);
    this.deck.rotation.set(this.pack.rotation.x * 1.2, this.pack.rotation.y * 1.2, 0);
  }

  /** Drawn beside the screen. What takes long is to get it from the graphics card, and the card on
   *  the screen goes on moving meanwhile. */
  async picture(w: number, h: number, insets: Insets): Promise<HTMLCanvasElement> {
    const { size, tilt, aim, deck, sway, renderer } = this;
    const before = {
      w: size.x,
      h: size.y,
      insets: { ...this.insets },
      tilt: tilt.clone(),
      aim: aim.clone(),
      turned: deck.rotation.clone(),
    };
    const target = new WebGLRenderTarget(w, h, { samples: 4 });
    this.lookAt(w, h, insets);
    // Here the foil shows its whole rainbow
    this.pose(0.2, 0.1);
    renderer.setRenderTarget(target);
    this.render();
    renderer.setRenderTarget(null);
    this.sway = sway;
    tilt.copy(before.tilt);
    aim.copy(before.aim);
    deck.rotation.copy(before.turned);
    this.lookAt(before.w, before.h, before.insets);
    this.update(0);
    try {
      const pixels = new Uint8Array(w * h * 4);
      await renderer.readRenderTargetPixelsAsync(target, 0, 0, w, h, pixels);
      return drawingOf(pixels, w, h);
    } finally {
      target.dispose();
    }
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  start(onFrame?: (ms: number) => void) {
    if (this.gone) return;
    this.stop();
    if (!this.entered && this.stage === "sealed") this.enter();
    this.entered = true;
    this.onFrame = onFrame;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const ms = now - (this.last || now);
      this.last = now;
      this.update(Math.min(ms / 1000, 0.05));
      this.render();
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

  private set tear(p: number) {
    for (const m of this.packMats) m.uniforms.uTear.value = p;
  }
  private get tear(): number {
    return this.packMats[0].uniforms.uTear.value;
  }

  /** It rises out of the dark and turns to the viewer */
  private enter() {
    gsap.fromTo(this.entry, { y: -3.4, turn: -1.25 }, { y: 0, turn: 0, duration: 1.3, ease: "power3.out" });
    gsap.fromTo(this.backdrop.uniforms.uLight, { value: -0.7 }, { value: 1, duration: 1.4, ease: "power1.inOut" });
    const { uPower } = this.glow.uniforms;
    gsap
      .timeline()
      .to(uPower, { value: 0.42, duration: 0.7, ease: "power2.out" })
      .to(uPower, { value: 0, duration: 1.1 });
  }

  hint() {
    if (this.stage !== "sealed" || this.tear > 0.02) return;
    gsap.fromTo(
      this.packMats.map((m) => m.uniforms.uSweep),
      { value: 0 },
      { value: 1, duration: 1.2, ease: "power1.inOut", overwrite: true },
    );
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
    const corner = (cx: number, cy: number) => {
      const p = new Vector3(cx, cy + this.entry.y, 0.2).project(this.camera);
      return { x: ((p.x + 1) / 2) * this.size.x, y: ((1 - p.y) / 2) * this.size.y };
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
    const glow = this.glow.uniforms;
    const cards = this.cards.slice(this.index, this.index + DEEP);
    const tl = gsap.timeline();
    tl.to(this, { tear: 1, duration: 0.2 + 0.6 * (1 - this.tear), ease: "power2.inOut" });
    tl.to(
      this.packMats.map((m) => m.uniforms.uGlow),
      { value: 1, duration: 0.45 },
      "<0.15",
    );
    tl.to(glow.uPower, { value: 0.5, duration: 0.45, ease: "power2.out" }, "<0.1");
    // The strip flies off
    tl.addLabel("off", ">-0.05");
    tl.to(this.strip.position, { x: 4.6, z: 2.4, duration: 1.0, ease: "power1.out" }, "off");
    tl.to(this.strip.position, { y: 1.5, duration: 0.36, ease: "power2.out" }, "off");
    tl.to(this.strip.position, { y: -13, duration: 0.75, ease: "power2.in" }, "off+=0.36");
    tl.to(this.strip.rotation, { z: -2.2, y: 2.2, duration: 1.1, ease: "none" }, "off");
    tl.add(this.burst(0, PACK.h * 0.4, 0.1), "off");
    // The cards come up, the wrapper drops away
    tl.addLabel("up", "off+=0.12");
    tl.add(() => cards.forEach(({ group }) => void (group.visible = true)), "up");
    cards.forEach(({ mat }, i) => tl.set(mat.uniforms.uShade, { value: i === 0 ? 1 : 0.8 }, "up"));
    tl.fromTo(this.deck.position, { y: -0.7 }, { y: 1.55, duration: 0.55, ease: "power3.out" }, "up");
    tl.to(this, { packY: -14, duration: 0.8, ease: "power2.in" }, "up+=0.30");
    tl.to(this.deck.position, { y: 0, duration: 0.75, ease: "back.out(1.4)" }, "up+=0.80");
    tl.to(this.frame, { ...ON_CARD, duration: 0.9, ease: "power3.inOut" }, "up+=0.55");
    tl.to(glow.uPower, { value: 0.12, duration: 0.9 }, "up+=0.8");
    tl.set(this.pack, { visible: false }, "up+=1.15");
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
    const glow = this.glow.uniforms;
    const room = this.backdrop.uniforms;
    gsap.killTweensOf([
      this,
      this.entry,
      this.frame,
      this.deck.position,
      this.strip.position,
      this.strip.rotation,
      glow.uPower,
      glow.uRays,
      room.uMix,
      room.uLight,
      this.specks.material.uniforms.uT,
    ]);
    gsap.killTweensOf(this.packMats.flatMap((m) => [m.uniforms.uSweep, m.uniforms.uGlow]));
    for (const { group, mat } of this.cards)
      gsap.killTweensOf([
        group.position,
        group.rotation,
        group.scale,
        mat.uniforms.uSweep,
        mat.uniforms.uShade,
        mat.uniforms.uBend,
      ]);
  }

  /** Every card face up in its place in the stack, only the last one face down */
  private stack() {
    this.cards.forEach(({ group, mat, rest }, i) => {
      group.visible = false;
      group.position.set(rest.x, rest.y, -Math.max(i - this.index, 0) * GAP);
      group.rotation.set(0, i === this.cards.length - 1 ? Math.PI : 0, rest.r);
      group.scale.set(1, 1, 1);
      Object.assign(mat.uniforms.uSweep, { value: 0 });
      Object.assign(mat.uniforms.uShade, { value: 1 });
      Object.assign(mat.uniforms.uBend, { value: 0 });
    });
  }

  private putBack(index: number) {
    this.still();
    this.index = index;
    this.stack();
    this.pack.visible = true;
    this.packY = this.entry.y = this.entry.turn = 0;
    this.strip.position.set(0, 0, 0);
    this.strip.rotation.set(0, 0, 0);
    this.deck.position.y = 0;
    this.specks.visible = false;
    for (const { uniforms } of this.packMats) uniforms.uTear.value = uniforms.uGlow.value = uniforms.uSweep.value = 0;
    Object.assign(this.frame, ON_PACK);
    const room = this.backdrop.uniforms;
    room.uArt.value = room.uNext.value = this.packArt;
    room.uMix.value = 0;
    room.uLight.value = 1;
    this.glow.uniforms.uPower.value = this.glow.uniforms.uRays.value = 0;
    this.glow.uniforms.uPrism.value = 0;
    this.glow.uniforms.uColor.value.set(...GOLD);
  }

  seal() {
    this.leaveFilm();
    this.putBack(0);
    this.go("sealed");
  }

  // ── The cards ──

  /** A light that passes over the card */
  private sweep(i: number, delay = 0) {
    const u = this.cards[i]?.mat.uniforms.uSweep;
    if (u) gsap.fromTo(u, { value: 0 }, { value: 1, duration: 1.15, delay, ease: "power1.inOut", overwrite: true });
  }

  private burst(x: number, y: number, z: number): gsap.core.Tween {
    return gsap.fromTo(
      this.specks.material.uniforms.uT,
      { value: 0 },
      {
        value: 2.4,
        duration: 2.4,
        ease: "none",
        immediateRender: false,
        onStart: () => {
          this.specks.position.set(x, y, z);
          this.specks.visible = true;
        },
        onComplete: () => void (this.specks.visible = false),
      },
    );
  }

  /** The backdrop follows the card on top, and a rare one brings its light along */
  private show(i: number) {
    const card = this.cards[i];
    const b = this.backdrop.uniforms;
    gsap.killTweensOf(b.uMix);
    if (b.uMix.value > 0.5) b.uArt.value = b.uNext.value;
    b.uNext.value = card.backdrop;
    b.uMix.value = 0;
    gsap.to(b.uMix, { value: 1, duration: 0.7, ease: "power1.inOut" });
    const glow = this.glow.uniforms;
    const bright =
      i < this.cards.length - 1 &&
      (card.rarity === "Majestic" || card.rarity === "Legendary" || card.rarity === "Fabled");
    gsap.killTweensOf([glow.uPower, glow.uRays]);
    if (bright) {
      glow.uColor.value.set(...LIGHT[card.rarity!]);
      glow.uPrism.value = card.rarity === "Fabled" ? 0.7 : 0;
      gsap
        .timeline()
        .to(glow.uPower, { value: 0.75, duration: 0.25, ease: "power2.out" })
        .to(glow.uRays, { value: 0.42, duration: 0.25 }, "<")
        .to(glow.uPower, { value: 0.22, duration: 1.3 })
        .to(glow.uRays, { value: 0.1, duration: 1.3 }, "<");
    } else gsap.to([glow.uPower, glow.uRays], { value: 0, duration: 0.5 });
  }

  drag(pixels: number) {
    if (this.stage !== "cards" && this.stage !== "last") return;
    const x = pixels * this.units;
    const before = this.cards[this.index - 1];
    if (before && (x > 0 || this.fetching)) {
      // To the right, the card before comes back with the finger
      this.fetching = x > 0;
      const { group, mat } = before;
      gsap.killTweensOf([group.position, group.rotation, mat.uniforms.uBend]);
      group.visible = this.fetching;
      group.position.set(this.camera.position.x - (this.size.x * this.units + CARD.w) / 2 + x, 0.1, 0.8);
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
      gsap.to(mat.uniforms.uShade, { value: depth === 0 ? 1 : 0.8, duration: 0.3, overwrite: true });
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
    const { group, mat, rarity } = this.cards[this.cards.length - 1];
    const glow = this.glow.uniforms;
    const light = this.backdrop.uniforms.uLight;
    const tl = gsap.timeline();
    tl.add(() => this.colorOf(rarity));
    // It rises, the room goes dark, light leaks out from behind
    tl.to(group.position, { z: 1.7, duration: 0.75, ease: "power2.inOut" }, 0);
    tl.to(light, { value: -0.55, duration: 0.6 }, 0);
    tl.to(glow.uPower, { value: 0.55, duration: 0.7, ease: "power2.in" }, 0);
    tl.to(glow.uRays, { value: 0.5, duration: 0.7, ease: "power2.in" }, 0.05);
    tl.to(
      group.rotation,
      { keyframes: { z: [0, 0.012, -0.014, 0.017, -0.02, 0.018, 0] }, duration: 0.6, ease: "none" },
      0.1,
    );
    // It turns
    tl.addLabel("turn", 0.72);
    tl.to(group.rotation, { y: Math.PI * 1.03, duration: 0.14, ease: "power1.out" }, "turn-=0.14");
    tl.to(group.rotation, { y: 0, duration: 1.15, ease: "back.out(1.1)" }, "turn");
    tl.to(glow.uPower, { value: 1.5, duration: 0.2, ease: "power2.out" }, "turn+=0.1");
    tl.to(glow.uRays, { value: 1.25, duration: 0.25, ease: "power2.out" }, "turn+=0.1");
    tl.add(this.burst(0, -0.4, -0.5), "turn+=0.14");
    tl.to(group.position, { x: 0, y: 0, z: 0, duration: 0.9, ease: "power2.inOut" }, "turn+=0.45");
    tl.fromTo(
      mat.uniforms.uSweep,
      { value: 0 },
      { value: 1, duration: 1.3, ease: "power1.inOut", immediateRender: false },
      "turn+=0.5",
    );
    tl.to(light, { value: 1, duration: 1.4 }, "turn+=0.5");
    tl.to(glow.uPower, { value: 0.34, duration: 1.6, ease: "power1.inOut" }, "turn+=0.45");
    tl.to(glow.uRays, { value: 0.3, duration: 1.6, ease: "power1.inOut" }, "turn+=0.45");
    return tl;
  }

  private colorOf(rarity: Rarity | undefined) {
    this.glow.uniforms.uColor.value.set(...(rarity ? LIGHT[rarity] : GOLD));
    this.glow.uniforms.uPrism.value = rarity === "Fabled" ? 0.85 : 0;
  }

  /** The light behind the year card once it's turned over */
  private shineLike(rarity: Rarity | undefined) {
    this.colorOf(rarity);
    this.glow.uniforms.uPower.value = 0.34;
    this.glow.uniforms.uRays.value = 0.3;
  }

  reveal() {
    if (this.stage !== "last") return;
    this.go("turning");
    gsap.killTweensOf([this.glow.uniforms.uPower, this.glow.uniforms.uRays]);
    this.story = this.turning();
    this.story.add(() => this.go("done"), "turn+=1.05");
  }

  /** Without the way there. The last card is face up then. */
  skipTo(i: number) {
    this.putBack(i);
    const last = i === this.cards.length - 1;
    this.pack.visible = false;
    Object.assign(this.frame, ON_CARD);
    this.cards.forEach(({ group }, k) => void (group.visible = k >= i && k < i + DEEP));
    const { group, rarity, backdrop } = this.cards[i];
    group.position.set(0, 0, 0);
    group.rotation.set(0, 0, 0);
    const room = this.backdrop.uniforms;
    room.uArt.value = room.uNext.value = backdrop;
    if (last) this.shineLike(rarity);
    this.go(last ? "done" : "cards");
  }

  /** The canvas belongs to the screen again. False if it already did. */
  private leaveFilm(): boolean {
    if (!this.filming || this.gone) return false;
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
    this.clock = 0;
    const tl = gsap.timeline({ paused: true });
    tl.fromTo(
      this.packMats.map((m) => m.uniforms.uSweep),
      { value: 0 },
      { value: 1, duration: 0.9, ease: "power1.inOut" },
      0.1,
    );
    tl.add(this.opening(), 0.75);
    tl.add(this.turning(), ">-1.45");
    tl.add(() => void (this.stage = "done"), ">-1.6");
    this.story = tl;
    const end = tl.duration() - 1;
    let now = 0;
    return {
      duration: end + FILM_END,
      at: (seconds) => {
        if (!this.filming) return this.renderer.domElement;
        tl.time(Math.min(seconds, tl.duration()));
        // At the end, the card turns in the light
        const t = Math.max(seconds - end, 0);
        this.point(Math.sin(t * 2.1) * 0.75, Math.sin(t * 1.3) * 0.3);
        this.update(seconds - now);
        this.render();
        now = seconds;
        return this.renderer.domElement;
      },
      end: () => {
        if (this.leaveFilm()) this.skipTo(last);
      },
    };
  }

  dispose() {
    this.gone = true;
    this.stop();
    this.still();
    gsap.killTweensOf(this.insets);
    this.textures.forEach((t) => t.dispose());
    this.baked.forEach((t) => t.dispose());
    this.geometries.forEach((g) => g.dispose());
    this.specks.geometry.dispose();
    for (const m of [this.backdrop, this.glow, this.specks.material, ...this.packMats, ...this.cards.map((c) => c.mat)])
      m.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
