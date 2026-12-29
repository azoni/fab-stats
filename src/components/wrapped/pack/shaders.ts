/** Shared by everything that shines: what the metal reflects, a small photo studio around the viewer. */
const STUDIO = /* glsl */ `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; // fract(p) can disagree with floor(p) by a hair, and that leaves dots
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// r: reflected direction, x to the right, y up, z to the viewer
float studio(vec3 r) {
  float k = .20 + .26 * smoothstep(-.9, .9, r.y) + .16 * smoothstep(.2, 1., r.z);
  vec2 d = vec2(r.x + .40 - r.y * .25, r.y - .30);
  k += 1.7 * smoothstep(.42, .04, length(vec2(max(abs(d.x) - .05, 0.), max(abs(d.y) - .16, 0.)) * vec2(1., .9))); // softbox, upper left
  k += 1.25 * smoothstep(.17, .0, abs(r.x - .50 + r.y * .22)) * smoothstep(1., .2, abs(r.y));                     // strip light, right
  k += .35 * smoothstep(.34, .0, abs(r.y + .60));                                                                // low light
  return k;
}
vec3 rainbow(float t) { return .5 + .5 * cos(6.28318 * (t + vec3(.0, .33, .67))); }
// Bright spots stay a picture instead of turning into white holes
vec3 film(vec3 c) { vec3 x = max(c - .72, 0.); return min(c, .72) + .28 * (1. - exp(-x / .34)); }
`;

export const CARD_VERTEX = /* glsl */ `
uniform float uBend;
varying vec2 vUv;
varying vec3 vPos, vN, vT, vB;
void main() {
  vUv = uv;
  vec3 p = position;
  p.z += uBend * p.x * p.x;
  float slope = 2. * uBend * p.x;
  vN = normalMatrix * normalize(vec3(-slope, 0., 1.));
  vT = normalMatrix * normalize(vec3(1., 0., slope));
  vB = normalMatrix * vec3(0., 1., 0.);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

export const CARD_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uFront, uFrontFoil, uBack, uBackFoil, uEtch;
uniform float uHolo;   // 1: the painting is cold foil
uniform float uSweep;  // a light passing over it, 0 to 1
uniform float uShade;  // 1 lit, less further down in the stack
uniform float uAlpha;
varying vec2 vUv;
varying vec3 vPos, vN, vT, vB;
${STUDIO}
float stamped(sampler2D map, vec2 uv) { return smoothstep(.55, .95, textureLod(map, uv, 1.).r); }
void main() {
  vec2 p = (vUv - .5) * vec2(5., 7.);
  vec2 q = abs(p) - vec2(2.5, 3.5) + .27;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .27;
  float w = fwidth(d);
  float shape = 1. - smoothstep(-w, w * .25, d);
  if (shape < .01) discard;

  float side = gl_FrontFacing ? 1. : -1.;
  vec2 uv = side > 0. ? vUv : vec2(1. - vUv.x, vUv.y);
  vec3 front = texture2D(uFront, uv).rgb, back = texture2D(uBack, uv).rgb;
  float foilF = texture2D(uFrontFoil, uv).r, foilB = texture2D(uBackFoil, uv).r;
  vec3 base = side > 0. ? front : back;
  float foil = side > 0. ? foilF : foilB;

  vec3 n = normalize(vN) * side, t = normalize(vT) * side, b = normalize(vB);
  vec3 v = normalize(-vPos);

  float g = noise(uv * vec2(420., 588.)) - .5, g2 = noise(uv.yx * vec2(31., 44.) + 7.) - .5;
  float gloss = studio(reflect(-v, n));
  float lum = dot(base, vec3(.3, .59, .11));

  // Paper with a thin varnish
  float facing = clamp(dot(n, v), 0., 1.);
  vec3 col = base * (.86 + .18 * facing) + vec3(1., .97, .92) * max(gloss - .7, 0.) * .05;

  vec2 tilt = vec2(dot(v, t), dot(v, b));
  float print = smoothstep(.55, 1., foil);

  if (uHolo > 0. && side > 0.) {
    // Cold foil under the painting. It's pressed into the shapes of the painting, with a rosette engraved behind the hero.
    vec3 etch = texture2D(uEtch, uv).rgb;
    vec2 slope = (etch.rg - .5) * 2.;
    // Calm where the face is, so it stays a face
    float open = smoothstep(.12, .34, length((uv - vec2(.5, .735)) * vec2(1., 1.15)));
    vec3 m = normalize(n + t * (slope.x * mix(.26, .46, open) + (g * .03 + g2 * .035) * open) + b * (slope.y * mix(.26, .46, open) + g2 * .035 * open));
    float light = studio(reflect(-v, m));
    float area = smoothstep(.12, .3, foil) * (1. - print) * uHolo;
    float along = dot(uv - .5, vec2(.92, .62));
    float phase = along * 1.15 + tilt.x * 1.8 + tilt.y * 1.3 + slope.x * .20 + slope.y * .14;
    float band = pow(.5 + .5 * cos((along * .92 + tilt.x * 1.7 + tilt.y * 1.0 + slope.x * .10) * 6.28318), 2.);
    vec3 r = rainbow(phase);
    // Without light on it, metal is dark: that's what makes the lit parts shine
    vec3 ink = pow(base, vec3(1.16));
    vec3 cold = ink * (.50 + .76 * (1. - exp(-light * .95)));
    float k = band * mix(.30, 1., open);
    cold = mix(cold, cold * (.42 + r * 1.25), k * .78);
    cold += r * k * (.035 + .12 * lum) + vec3(1., .98, .95) * max(light - 1., 0.) * .10 * mix(.4, 1., open);
    // The engraved lines light up where they face a lamp
    vec2 fan = uv - vec2(.5, .70);
    float turn = atan(fan.y * 1.4, fan.x);
    float line = texture2D(uFrontFoil, uv).g * open;
    float catchLight = pow(.5 + .5 * cos(turn * 2. - tilt.x * 5.2 - tilt.y * 3.6 + .9), 7.);
    cold += mix(vec3(1.), rainbow(turn * .32 + tilt.x * 1.2 + length(fan) * .9), .5) * line * (.07 + .90 * catchLight);
    col = mix(col, cold, area);
    // Glints that come and go as the card turns
    vec2 cell = uv * vec2(46., 64.);
    vec2 id = floor(cell);
    vec2 at = vec2(hash(id + 1.7), hash(id + 9.2)) * .7 + .15;
    float seed = hash(id + 4.4);
    vec2 off = (fract(cell) - at) * vec2(1., 1.);
    float star = exp(-dot(off, off) * 90.) + .5 * exp(-abs(off.x) * 9. - abs(off.y) * 60.) + .5 * exp(-abs(off.y) * 9. - abs(off.x) * 60.);
    float blink = pow(max(cos(seed * 61. + tilt.x * 13. + tilt.y * 9.), 0.), 26.) * step(.62, hash(id + 6.1));
    col += star * blink * mix(vec3(1.), r, .4) * area * mix(.15, 1., open) * 1.1;
  }

  // Gold print, a little raised
  vec2 px = vec2(1. / 500., 1. / 700.) * 1.4;
  vec2 rise = side > 0.
    ? vec2(stamped(uFrontFoil, uv + vec2(px.x, 0.)) - stamped(uFrontFoil, uv - vec2(px.x, 0.)), stamped(uFrontFoil, uv + vec2(0., px.y)) - stamped(uFrontFoil, uv - vec2(0., px.y)))
    : vec2(stamped(uBackFoil, uv + vec2(px.x, 0.)) - stamped(uBackFoil, uv - vec2(px.x, 0.)), stamped(uBackFoil, uv + vec2(0., px.y)) - stamped(uBackFoil, uv - vec2(0., px.y)));
  vec3 gm = normalize(n + t * (g * .035 + g2 * .10 - rise.x * .34) + b * (g2 * .10 - g * .03 - rise.y * .34));
  float gl = studio(reflect(-v, gm));
  float hit = 1. - exp(-max(gl - .7, 0.) * 1.5);
  vec3 metal = pow(base, vec3(1. + .5 * hit)) * (.82 + .24 * gl) + vec3(1., .80, .42) * hit * (.10 + .24 * lum);
  if (uHolo > 0. && side > 0.) metal += rainbow(uv.x * 1.4 + uv.y * .8 + tilt.x * 2.4) * max(gl - .6, 0.) * .10;
  col = mix(col, metal, print);

  // The passing light
  float s = (uv.x * .8 + uv.y * .45) - (uSweep * 2.1 - .45);
  float sweep = exp(-s * s * 46.) * step(.001, uSweep) * step(uSweep, .999);
  col += (vec3(1., .95, .84) * .16 + metal * print * 1.0 + base * .35) * sweep;

  // The cut edge catches a little light
  col += vec3(1., .9, .7) * smoothstep(-.045, -.0, d) * .10;
  gl_FragColor = vec4(film(col) * uShade, shape * uAlpha);
}
`;

/** A height from 0 to 1 in two channels: the 256 steps of a single one would show as lines on the metal. */
const HEIGHT = /* glsl */ `
vec4 heightColor(float h) { h = clamp(h, 0., 1.) * 255.; return vec4(floor(h) / 255., fract(h), 0., 1.); }
`;

/** The relief the foil is engraved with, from the painting: how high it is. */
export const ETCH_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uFront;
varying vec2 vUv;
${HEIGHT}
void main() {
  float h = 0., k = 0.;
  for (int i = 0; i < 28; i++) {
    float a = float(i) * 2.39996, r = sqrt(float(i) + .5) / 5.4;
    float w = exp(-r * r * 2.2);
    h += dot(textureLod(uFront, vUv + vec2(cos(a), sin(a) / 1.4) * r * .034, 3.).rgb, vec3(.33)) * w;
    k += w;
  }
  gl_FragColor = heightColor(h / k);
}
`;

/** The creases of the wrapper: how high they are, halved. */
export const CREASE_FRAGMENT = /* glsl */ `
precision highp float;
varying vec2 vUv;
${STUDIO}
${HEIGHT}
float ridge(vec2 p, float soft) { float x = 2. * noise(p) - 1.; return 1. - sqrt(x * x + soft); }
void main() {
  vec2 uv = vUv;
  float end = max(smoothstep(.70, .955, uv.y), smoothstep(.30, .045, uv.y));  // gathers at the sealed ends
  float edge = smoothstep(.34, .5, abs(uv.x - .5));
  vec2 wv = uv + .03 * vec2(noise(uv * 4.) - .5, noise(uv * 4. + 9.) - .5);
  float h = 0.;
  h += .62 * pow(max(ridge(vec2(wv.x * 8., wv.y * 1.5) + 3., .02), 0.), 2.4) * end;       // long folds
  h += .26 * pow(max(ridge(vec2(wv.x * 17., wv.y * 3.2) + 11., .03), 0.), 2.) * end;
  h += .34 * noise(wv * vec2(2.3, 2.6) + 20.) * (1. - end * .6);                          // soft dents
  h += .07 * noise(wv * vec2(6., 7.) + 31.) * (1. - end);
  h += .22 * pow(max(ridge(vec2(wv.y * 9., wv.x * 4.) + 40., .03), 0.), 2.4) * edge;
  gl_FragColor = heightColor(h * .5);
}
`;

/** From heights to slopes, in red and green. A step of its own: working out the heights around every
 *  point in one go takes a graphics card a second to learn. */
export const SLOPE_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uHeights;
uniform vec2 uStep, uGain;
uniform float uLimit;
varying vec2 vUv;
float height(vec2 uv) { vec2 h = texture2D(uHeights, uv).rg; return h.r + h.g / 255.; }
void main() {
  vec2 x = vec2(uStep.x, 0.), y = vec2(0., uStep.y);
  vec2 s = vec2(height(vUv + x) - height(vUv - x), height(vUv + y) - height(vUv - y)) * uGain;
  s /= 1. + length(s) * uLimit;
  gl_FragColor = vec4(clamp(s * .5 + .5, 0., 1.), 0., 1.);
}
`;

const TEAR = /* glsl */ `
float tearLine(float x) {
  return .904 + .0052 * sin(x * 31. + 1.) * sin(x * 13.) + .0036 * sin(x * 97.) + .0022 * sin(x * 211. + 2.);
}
`;

export const PACK_VERTEX = /* glsl */ `
uniform float uTear;   // 0 sealed, 1 torn off, from left to right
uniform float uStrip;  // 1 for the strip at the top
uniform float uPuff;   // how much air is in it
varying vec2 vUv;
varying vec3 vPos, vN, vT, vB;
varying float vFree;
void main() {
  vUv = uv;
  vec3 p = position;
  vec2 c = uv * 2. - 1.;
  float cx = 1. - pow(abs(c.x), 3.), cy = 1. - pow(abs(c.y), 5.);
  p.z += uPuff * .62 * cx * cy;
  vec3 n = normalize(vec3(uPuff * .62 * 3. * pow(abs(c.x), 2.) * sign(c.x) * cy / 2.8, uPuff * .62 * 5. * pow(abs(c.y), 4.) * sign(c.y) * cx / 4.6, 1.));
  vec3 t = normalize(vec3(1., 0., -n.x / n.z));
  vFree = 0.;
  if (uStrip > .5) {
    // Rolls up behind the finger that tears it
    float front = (uTear * 1.12 - .06 - .5) * 5.6;
    float d = front - p.x;
    if (d > 0.) {
      vFree = 1.;
      float R = .62;
      float a = min(d / R, 2.75);
      float rest = max(d - a * R, 0.);
      vec3 q = p;
      q.x = front - R * sin(a) - rest * cos(a);
      q.z = p.z + R * (1. - cos(a)) + rest * sin(a);
      q.y = p.y + .10 * a + rest * .16;
      p = q;
      n = vec3(sin(a), 0., cos(a));
      t = vec3(cos(a), 0., -sin(a));
    }
  }
  vN = normalMatrix * n;
  vT = normalMatrix * t;
  vB = normalMatrix * vec3(0., 1., 0.);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

export const PACK_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uFront, uFoil, uCrease;
uniform float uTear, uStrip, uSweep, uAlpha, uGlow;
uniform vec3 uTint;
varying vec2 vUv;
varying vec3 vPos, vN, vT, vB;
varying float vFree;
${STUDIO}
${TEAR}
void main() {
  // Pinked edges, top and bottom
  float zig = abs(fract(vUv.x * 46.) - .5) * .0085;
  if (vUv.y > 1. - zig || vUv.y < zig) discard;
  float line = tearLine(vUv.x);
  float torn = smoothstep(.0, .02, uTear * 1.12 - .06 - vUv.x);
  if (uStrip > .5 ? vUv.y < line : vUv.y > line) discard;

  float side = gl_FrontFacing ? 1. : -1.;
  vec3 n = normalize(vN), t = normalize(vT), b = normalize(vB), v = normalize(-vPos);
  vec4 crease = texture2D(uCrease, vUv);
  // Smoother where the name of the maker is printed
  float calm = smoothstep(.10, .34, length((vUv - vec2(.5, .815)) * vec2(1., 1.9)));
  vec2 slope = (crease.rg - .5) * 4.6 * mix(.22, 1., calm);
  // Pressed ribs in the sealed ends
  float end = max(smoothstep(.9365, .9400, vUv.y), smoothstep(.0635, .0600, vUv.y));
  float rib = vUv.x * 74.;
  float ribs = cos(rib * 6.28318) * (1. - smoothstep(.25, .6, fwidth(rib)));
  slope = mix(slope, slope * .35 + vec2(ribs * .62, 0.), end);
  float fine = noise(vUv * vec2(520., 850.)) - .5;
  vec3 m = normalize(n - t * slope.x - b * slope.y + (t + b) * fine * .03) * side;
  float light = studio(reflect(-v, m));

  vec3 base = texture2D(uFront, vUv).rgb;
  float foil = texture2D(uFoil, vUv).r;
  float print = smoothstep(.5, 1., foil);
  float lum = dot(base, vec3(.3, .59, .11));
  float diffuse = .66 + .44 * clamp(dot(m, normalize(vec3(-.35, .55, .8))), 0., 1.);
  float fres = pow(1. - clamp(dot(m, v), 0., 1.), 3.);
  // Printed film: the picture, with the foil under it showing as light
  float dark = 1. - smoothstep(.25, .95, lum);
  vec3 glare = (base * .55 + uTint * .10 + .05) * max(light - .46, 0.) * mix(.24, .74, dark) + vec3(1., .96, .9) * max(light - 1.35, 0.) * .26 + uTint * fres * .4;
  vec3 col = base * diffuse;
  col = 1. - (1. - min(col, 1.)) * (1. - min(glare, .9));
  vec3 metal = base * (.78 + .56 * light) + vec3(1., .90, .66) * pow(max(light - .9, 0.), 1.25) * .62;
  col = mix(col, metal, print);
  col += vec3(1., .78, .40) * light * foil * (1. - print) * .34;
  vec3 silver = vec3(.80, .80, .82) * (light * .85 + .14);
  col = mix(col, mix(metal, silver * vec3(1., .93, .78), .4), end * .85);

  if (side < 0.) col = silver * .92;                                // the bare inside
  float rim = abs(vUv.y - line);
  col = mix(col, vec3(.93, .91, .87) * (.5 + .5 * light), smoothstep(.0044, .0022, rim) * torn);  // torn film is white
  col += vec3(1., .74, .36) * uGlow * smoothstep(.085, .0, line - vUv.y) * (1. - uStrip) * .55;

  float s = (vUv.x * .8 + vUv.y * .5) - (uSweep * 2.2 - .45);
  col += (metal * print * 1.1 + vec3(1., .95, .85) * .16 + base * .45) * exp(-s * s * 40.) * step(.001, uSweep) * step(uSweep, .999);
  gl_FragColor = vec4(film(col), uAlpha);
}
`;

export const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;

export const BACKDROP_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, .9999, 1.); }
`;

/** The painting far out of focus, with a pool of light behind the card. */
export const BACKDROP_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uArt, uNext;
uniform vec2 uCover, uShift;
uniform float uLight, uMix;
uniform vec3 uTint;
varying vec2 vUv;
// Bicubic, or the few pixels of the small picture show as diamonds
vec3 smoothArt(sampler2D map, vec2 uv) {
  vec2 size = vec2(48.), st = uv * size - .5, f = fract(st), i = floor(st);
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, p0 = (i - .5) / size, p12 = (i + .5 + w2 / w12) / size, p3 = (i + 2.5) / size;
  return (texture2D(map, vec2(p12.x, p0.y)).rgb * w12.x * w0.y + texture2D(map, vec2(p0.x, p12.y)).rgb * w0.x * w12.y + texture2D(map, p12).rgb * w12.x * w12.y + texture2D(map, vec2(p3.x, p12.y)).rgb * w3.x * w12.y + texture2D(map, vec2(p12.x, p3.y)).rgb * w12.x * w3.y)
    / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}
void main() {
  vec2 uv = (vUv - .5) * uCover + .5 + uShift;
  vec3 art = smoothArt(uArt, uv);
  if (uMix > 0.) art = mix(art, smoothArt(uNext, uv), uMix);
  float d = length((vUv - vec2(.5, .53)) * vec2(1.02, 1.));
  art = mix(vec3(dot(art, vec3(.33))), art, 1.35);
  float lit = .5 + .5 * uLight;
  vec3 col = art * mix(.56, .13, smoothstep(.10, .72, d)) * lit;
  col += uTint * .22 * smoothstep(.66, .0, d) * max(uLight, 0.);
  col += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 90.;
  gl_FragColor = vec4(max(col, 0.), 1.);
}
`;

/** Light behind the pack and behind rare cards, with beams that turn slowly. */
export const GLOW_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uPower, uRays, uPrism, uTime;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  if (uPower + uRays < .004) discard;
  vec2 c = vUv - .5;
  float d = length(c) * 2., a = atan(c.y, c.x);
  float soft = pow(max(1. - d, 0.), 3.2);
  float beams = .62 * pow(.5 + .5 * sin(a * 8. + uTime * .32 + sin(a * 3. - uTime * .21) * 1.4), 3.) + .5 * pow(.5 + .5 * sin(a * 13. - uTime * .25 + sin(a * 2. + uTime * .13) * 1.1), 4.);
  float reach = pow(max(1. - d, 0.), 1.7);
  vec3 col = mix(uColor, .55 + .45 * cos(6.28318 * (a / 6.28318 * 2. + uTime * .04 + vec3(0., .33, .67))), uPrism);
  vec3 glow = col * (soft * uPower + beams * reach * uRays);
  glow += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 110.;
  gl_FragColor = vec4(max(glow, 0.), 1.);
}
`;

export const GLOW_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

/** Bits of foil, thrown up and falling. */
export const SPECK_VERTEX = /* glsl */ `
attribute vec3 aFrom, aSpeed, aSpin;
attribute float aSize;
attribute vec3 aColor;
uniform float uT;
varying vec3 vColor;
varying vec3 vN;
varying vec3 vPos;
varying float vFade;
mat3 turn(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.y * c.z, s.x * s.y * c.z - c.x * s.z, c.x * s.y * c.z + s.x * s.z, c.y * s.z, s.x * s.y * s.z + c.x * c.z, c.x * s.y * s.z - s.x * c.z, -s.y, s.x * c.y, c.x * c.y);
}
void main() {
  float drag = (1. - exp(-uT * 1.7)) / 1.7;
  vec3 at = aFrom + aSpeed * drag + vec3(sin(uT * 2. + aSpin.x * 3.) * .25 * uT * .4, -1.25 * uT * uT, 0.);
  mat3 r = turn(aSpin * (uT * 1.6 + 1.));
  vec4 mv = modelViewMatrix * vec4(at + r * (position * vec3(aSize, aSize * 1.7, 1.)), 1.);
  vN = normalMatrix * (r * vec3(0., 0., 1.));
  vPos = mv.xyz;
  vColor = aColor;
  vFade = smoothstep(.0, .06, uT) * (1. - smoothstep(1.3, 2.3, uT));
  gl_Position = projectionMatrix * mv;
}
`;

export const SPECK_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vColor, vN, vPos;
varying float vFade;
${STUDIO}
void main() {
  vec3 v = normalize(-vPos), n = normalize(vN);
  if (dot(n, v) < 0.) n = -n;
  float light = studio(reflect(-v, n));
  gl_FragColor = vec4(vColor * (light * .9 + .06) + pow(max(light - 1.1, 0.), 1.5), vFade);
}
`;
