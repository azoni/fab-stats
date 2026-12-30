import {
  AdditiveBlending,
  CanvasTexture,
  ClampToEdgeWrapping,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoColorSpace,
  PerspectiveCamera,
  PlaneGeometry,
  RedFormat,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  UnsignedByteType,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
  type IUniform,
  type Object3D,
  type ShaderMaterialParameters,
} from "three";
import type { Image } from "./canvas";
import { BLUR_SHADER, GLOW_SHADER } from "./shaders";

export const FOV = 26;
/** An effect that takes longer than this is waited for in the ordinary way */
const PATIENCE_MS = 4000;
/** What dazzles is drawn this high, and out of focus: nobody sees more of a glow */
const GLOW_H = 300;

/** Colors to look at, numbers to calculate with, or a single number for every pixel */
type Kind = "colors" | "numbers" | "one number";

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

/** Everything that's needed to draw a scene: the graphics card, the camera, the light, and the glow
 *  around whatever dazzles. */
export class Studio {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  /** Sees far: the less room the buttons leave, the further back it stands. */
  readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 1000);
  /** All materials look at the same ones */
  readonly light = { uRoom: { value: 1 }, uGlare: { value: 0 }, uTime: { value: 0 } };
  readonly size = new Vector2(1, 1);
  gone = false;
  private readonly things: { dispose(): void }[] = [];
  /** Effects the graphics card is still learning */
  private readonly learning: Promise<void>[] = [];
  private readonly targets: WebGLRenderTarget[];
  private readonly blur: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly glow: Mesh<PlaneGeometry, ShaderMaterial>;

  /** Fails without a graphics card that can do this. */
  constructor(element: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas: element,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: true,
    });
    // The shaders turn light into colors themselves. This way the same ones do for the screen and for pictures.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    // Without one of the effects there is nothing to see. Whoever shows the pack hears that the
    // graphics card is gone, and draws it flat.
    this.renderer.debug.onShaderError = () => this.renderer.forceContextLoss();

    const { extensions } = this.renderer;
    const type =
      extensions.has("EXT_color_buffer_float") || extensions.has("EXT_color_buffer_half_float")
        ? HalfFloatType
        : UnsignedByteType;
    // What dazzles and a copy to blur it, and both again for the wide glow
    this.targets = [0, 1, 2, 3].map(() =>
      this.keep(
        new WebGLRenderTarget(4, 4, { type, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: true }),
      ),
    );
    const [close, , wide] = this.targets;
    this.blur = this.overlay({
      ...BLUR_SHADER,
      uniforms: { uFrom: { value: null }, uStep: { value: new Vector2() } },
    });
    this.glow = this.overlay({
      ...GLOW_SHADER,
      transparent: true,
      blending: AdditiveBlending,
      uniforms: { uClose: { value: close.texture }, uWide: { value: wide.texture } },
    });
    this.learn(this.blur);
    this.learn(this.glow);
  }

  /** Disposed together with everything else */
  keep<T extends { dispose(): void }>(thing: T): T {
    this.things.push(thing);
    return thing;
  }

  material(parameters: ShaderMaterialParameters & { uniforms: Record<string, IUniform> }): ShaderMaterial {
    return this.keep(new ShaderMaterial({ ...parameters, uniforms: { ...this.light, ...parameters.uniforms } }));
  }

  private overlay(parameters: ShaderMaterialParameters) {
    const mesh = new Mesh(
      this.keep(new PlaneGeometry(2, 2)),
      this.keep(new ShaderMaterial({ depthTest: false, depthWrite: false, ...parameters })),
    );
    mesh.frustumCulled = false;
    return mesh;
  }

  /** With `once`, a drawing lets go of its memory as soon as the graphics card has it. */
  texture(image: Image, kind: Kind = "colors", { mip = true, once = false } = {}): Texture {
    const t = this.keep(image instanceof HTMLCanvasElement ? new CanvasTexture(image) : new Texture(image));
    t.flipY = false;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.colorSpace = kind === "colors" ? SRGBColorSpace : NoColorSpace;
    t.format = kind === "one number" ? RedFormat : RGBAFormat;
    t.generateMipmaps = mip;
    t.minFilter = mip ? LinearMipmapLinearFilter : LinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = mip ? Math.min(8, this.renderer.capabilities.getMaxAnisotropy()) : 1;
    t.needsUpdate = true;
    // Hand it to the graphics card right away, so no frame has to wait for it later
    this.renderer.initTexture(t);
    if (once && image instanceof HTMLCanvasElement) image.width = image.height = 0;
    return t;
  }

  /** The graphics card learns the effects of these things beside everything else. Otherwise the page
   *  would stand still for it when they are drawn for the first time. */
  learn(what: Object3D) {
    this.learning.push(
      Promise.race([
        this.renderer.compileAsync(what, this.camera, this.scene),
        new Promise((resolve) => setTimeout(resolve, PATIENCE_MS)),
      ]).then(() => {}),
    );
  }

  async ready() {
    await Promise.all(this.learning);
  }

  /** For a picture of this many pixels of the page. Fills the canvas, if there is a `ratio`. */
  lookAt(w: number, h: number, ratio?: number) {
    if (ratio) {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w, h, false);
    }
    this.size.set(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.targets.forEach((target, i) => {
      const height = i < 2 ? GLOW_H : GLOW_H / 4;
      target.setSize(Math.max(Math.round((height * w) / h), 8), height);
    });
  }

  private pass(from: WebGLRenderTarget, to: WebGLRenderTarget, x: number, y: number) {
    const { uFrom, uStep } = this.blur.material.uniforms;
    uFrom.value = from.texture;
    uStep.value.set(x / to.width, y / to.height);
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.blur, this.camera);
  }

  render(target: WebGLRenderTarget | null = null) {
    const { renderer, scene, camera, light } = this;
    const [close, copy, wide, wideCopy] = this.targets;
    light.uGlare.value = 1;
    renderer.setRenderTarget(close);
    renderer.render(scene, camera);
    light.uGlare.value = 0;
    this.pass(close, copy, 1, 0);
    this.pass(copy, close, 0, 1);
    this.pass(close, wideCopy, 1, 0);
    this.pass(wideCopy, wide, 0, 1);
    this.pass(wide, wideCopy, 1.7, 0);
    this.pass(wideCopy, wide, 0, 1.7);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.autoClear = false;
    renderer.render(this.glow, camera);
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
  }

  /** Drawn beside the screen. What takes long is to get it from the graphics card, and the card on
   *  the screen goes on moving meanwhile. */
  picture(w: number, h: number): Promise<HTMLCanvasElement> {
    const target = new WebGLRenderTarget(w, h, { samples: 4 });
    this.render(target);
    const pixels = new Uint8Array(w * h * 4);
    return this.renderer
      .readRenderTargetPixelsAsync(target, 0, 0, w, h, pixels)
      .then(() => drawingOf(pixels, w, h))
      .finally(() => target.dispose());
  }

  dispose() {
    this.gone = true;
    this.things.forEach((thing) => thing.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
