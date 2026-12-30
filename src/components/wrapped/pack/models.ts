/** The things in the scene: cards, the wrapper, gold leaf, dust and the wall behind them. */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  Points,
  Vector2,
  Vector3,
  Vector4,
  type ShaderMaterial,
  type Texture,
} from "three";
import type { Rarity } from "@/lib/wrapped-cards";
import { CARD_H, CARD_W } from "./draw-card";
import { CARD_SHADER, DUST_SHADER, FLAKE_SHADER, PACK_SHADER, WALL_SHADER } from "./shaders";
import type { Studio } from "./studio";
import type { CardLayers } from "./view";

export const CARD = { w: 5, h: 7 };
export const PACK = { w: 5.6, h: 9.184 };
/** Half as thick as a card is */
const HALF = 0.024;
const CORNER = 0.27;

/** The light that a rare card brings along, and the color of the stone on it */
export const LIGHT: Record<Rarity, [number, number, number]> = {
  Rare: [0.07, 0.27, 0.76],
  "Super Rare": [0.33, 0.12, 0.76],
  Majestic: [0.76, 0.05, 0.04],
  Legendary: [0.9, 0.38, 0.03],
  Fabled: [0.75, 0.8, 1],
};
export const LAMP: [number, number, number] = [1, 0.62, 0.26];

/** Always the same numbers, so every pack opens in the same way */
function dice(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** A thin slab with round corners and a cut edge. It can bend along its width. */
export function cardShape(): BufferGeometry {
  const { w, h } = CARD;
  const [CURVE, MIDDLE] = [10, 14];
  /** From left to right: where, how high, and which way the edge looks */
  const columns: { x: number; y: number; nx: number; ny: number }[] = [];
  const curve = (side: -1 | 1) => (i: number) => {
    const a = ((i / CURVE) * Math.PI) / 2;
    return {
      x: side * (w / 2 - CORNER + CORNER * Math.cos(a)),
      y: h / 2 - CORNER + CORNER * Math.sin(a),
      nx: side * Math.cos(a),
      ny: Math.sin(a),
    };
  };
  for (let i = 0; i <= CURVE; i++) columns.push(curve(-1)(i));
  for (let i = 1; i < MIDDLE; i++)
    columns.push({ x: (w / 2 - CORNER) * ((2 * i) / MIDDLE - 1), y: h / 2, nx: 0, ny: 1 });
  for (let i = CURVE; i >= 0; i--) columns.push(curve(1)(i));

  const position: number[] = [];
  const normal: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const point = (x: number, y: number, z: number, n: [number, number, number], which: number) => {
    position.push(x, y, z);
    normal.push(...n);
    part.push(which);
    return part.length - 1;
  };
  /** Between two rows of points */
  const band = (a: number[], b: number[]) => {
    for (let i = 0; i + 1 < a.length; i++) index.push(a[i], b[i], a[i + 1], a[i + 1], b[i], b[i + 1]);
  };
  for (const [which, z] of [
    [0, HALF],
    [1, -HALF],
  ]) {
    const n: [number, number, number] = [0, 0, z > 0 ? 1 : -1];
    const top = columns.map(({ x, y }) => point(x, y, z, n, which));
    const foot = columns.map(({ x, y }) => point(x, -y, z, n, which));
    if (z > 0) band(top, foot);
    else band(foot, top);
  }
  // Once around, and back to where it began
  const around = [...columns, ...columns.map(({ y, ny, ...c }) => ({ ...c, y: -y, ny: -ny })).reverse(), columns[0]];
  const edge = (z: number) => around.map(({ x, y, nx, ny }) => point(x, y, z, [nx, ny, 0], 2));
  band(edge(-HALF), edge(HALF));

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute("aPart", new BufferAttribute(new Float32Array(part), 1));
  geometry.setIndex(index);
  return geometry;
}

export function cardMaterial(studio: Studio): ShaderMaterial {
  return studio.material({
    ...CARD_SHADER,
    uniforms: {
      uArt: { value: null },
      uFar: { value: null },
      uRelief: { value: null },
      uPlates: { value: null },
      uBack: { value: null },
      uPlace: { value: new Vector4(0, 0, 1, 1) },
      uFade: { value: new Vector2(0.5, 0.8) },
      uGem: { value: new Vector3() },
      uFlat: { value: 1 },
      uHolo: { value: 0 },
      uDeep: { value: 1 },
      uSweep: { value: 0 },
      uShade: { value: 1 },
      uBend: { value: 0 },
    },
  });
}

/** Puts the painting and the print on a card. Returns what belongs to nothing else. */
export function dress(studio: Studio, { uniforms }: ShaderMaterial, layers: CardLayers, rarity?: Rarity): Texture[] {
  const { art, far, relief, place } = layers.picture;
  uniforms.uFar.value = studio.texture(far, "colors", { mip: false });
  uniforms.uArt.value = studio.texture(art, "colors", { once: true });
  uniforms.uPlates.value = studio.texture(layers.plates, "numbers", { once: true });
  uniforms.uRelief.value = relief && studio.texture(relief, "one number");
  uniforms.uFlat.value = relief ? 0 : 1;
  uniforms.uPlace.value.set(place.x / CARD_W, place.y / CARD_H, place.w / CARD_W, place.h / CARD_H);
  uniforms.uFade.value.set(...layers.fade.map((y) => y / CARD_H));
  uniforms.uGem.value.set(...(rarity ? LIGHT[rarity] : [0, 0, 0]));
  return [uniforms.uArt.value, uniforms.uFar.value, uniforms.uPlates.value, uniforms.uRelief.value].filter(Boolean);
}

/** The pack and the strip at its top that tears off, both from the same sheet */
export function wrapperOf(studio: Studio) {
  const sheet = studio.keep(new PlaneGeometry(PACK.w, PACK.h, 84, 132));
  const shared = { uPrint: { value: null }, uStamp: { value: null }, uFilm: { value: null } };
  const group = new Group();
  const [body, strip] = [0, 1].map((which) => {
    const material = studio.material({
      ...PACK_SHADER,
      side: DoubleSide,
      // The torn edge has soft pixels, too, without anything having to be sorted
      alphaToCoverage: true,
      uniforms: {
        ...shared,
        uStrip: { value: which },
        uTear: { value: 0 },
        uSweep: { value: 0 },
        uGlow: { value: 0 },
      },
    });
    const mesh = new Mesh(sheet, material);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  });
  return { group, strip, materials: [body.material, strip.material], print: shared };
}

/** How many pieces of gold leaf fly when a pack opens, and at the most */
export const FLAKES = { some: 120, most: 300 };

export function flakesOf(studio: Studio) {
  const n = FLAKES.most;
  const geometry = studio.keep(new InstancedBufferGeometry());
  const quad = new PlaneGeometry(1, 1, 3, 3);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.instanceCount = FLAKES.some;
  const rnd = dice(11);
  const from = new Float32Array(n * 3);
  const speed = new Float32Array(n * 3);
  const spin = new Float32Array(n * 3);
  const size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (rnd() - 0.5) * 2.7;
    const v = 3.5 + rnd() * 9.5;
    from.set([(rnd() - 0.5) * 4.6, (rnd() - 0.5) * 0.4, 0.3 + rnd() * 0.5], i * 3);
    speed.set([Math.sin(a) * v * 0.9, Math.cos(a) * v * 0.95, (rnd() - 0.6) * 6], i * 3);
    spin.set([(rnd() - 0.5) * 7, (rnd() - 0.5) * 7, (rnd() - 0.5) * 5], i * 3);
    // Many crumbs, a few large pieces
    size[i] = 0.05 + rnd() ** 4 * 0.3;
  }
  for (const [name, values, length] of [
    ["aFrom", from, 3],
    ["aSpeed", speed, 3],
    ["aSpin", spin, 3],
    ["aSize", size, 1],
  ] as const)
    geometry.setAttribute(name, new InstancedBufferAttribute(values, length));
  const mesh = new Mesh(
    geometry,
    studio.material({
      ...FLAKE_SHADER,
      side: DoubleSide,
      transparent: true,
      uniforms: { uT: { value: 0 }, uTint: { value: new Vector3() }, uTinted: { value: 0 } },
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 2;
  return mesh;
}

export function dustOf(studio: Studio) {
  const n = 54;
  const rnd = dice(5);
  const position = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    position.set([(rnd() - 0.5) * 15, 0, -2 + rnd() * 1.6], i * 3);
    seed[i] = rnd();
  }
  const geometry = studio.keep(new BufferGeometry());
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSeed", new BufferAttribute(seed, 1));
  const points = new Points(
    geometry,
    studio.material({
      ...DUST_SHADER,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uPixels: { value: 1 } },
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}

export function wallOf(studio: Studio) {
  const wall = new Mesh(
    studio.keep(new PlaneGeometry(90, 50)),
    studio.material({
      ...WALL_SHADER,
      uniforms: {
        uColors: { value: null },
        uNext: { value: null },
        uMix: { value: 0 },
        uBody: { value: new Vector4(0, 0, PACK.w / 2, PACK.h / 2) },
        uTurn: { value: 0 },
        uSoft: { value: 1 },
        uDark: { value: 1 },
        uPower: { value: 0 },
        uRays: { value: 0 },
        uPrism: { value: 0 },
        uColor: { value: new Vector3(...LAMP) },
        uWarm: { value: 0.3 },
      },
    }),
  );
  wall.position.z = -2.4;
  return wall;
}
