/**
 * What the graphics card does. Colors are light here, not what a screen gets: `shown` turns one into
 * the other at the very end. Pictures begin at their top row, so `c` goes from 0 at the top left of
 * a card to 1 at the bottom right.
 */

/** Shared by everything that shines: what it reflects, a photo studio around the viewer. */
const STUDIO = /* glsl */ `
precision highp float;
uniform float uRoom;   // how bright the room is, usually 1
uniform float uGlare;  // 1: only what dazzles gets drawn, for the glow around it
uniform float uTime;
const vec3 GOLD = vec3(1., .70, .29), INK = vec3(.0021, .0018, .0015);
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; // fract(p) can disagree with floor(p) by a hair, and that leaves dots
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float lamp(vec2 p, vec2 at, vec2 size, float soft) {
  vec2 d = max(abs(p - at) - size, 0.);
  return exp(-dot(d, d) / (soft * soft));
}
// Where a mirror looks, as a place on the wall of lamps
vec2 looks(vec3 r) { return r.xy / (1. + max(r.z, -.5)); }
const vec2 KEY = vec2(-.34, .30), STRIP = vec2(.47, .04);
const vec3 WARM = vec3(1., .95, .87), COOL = vec3(.80, .90, 1.);
// Gold. Where it's dark, light has gone back and forth between the walls of the metal, and gets redder
vec3 gilt(vec3 light) { return light * mix(vec3(1., .60, .17), GOLD, smoothstep(.05, .75, light.g)) * 1.18; }
// r: x to the right, y up, z to the viewer
vec3 studio(vec3 r) {
  vec2 p = looks(r);
  // A large white cloth above. Its edge runs through whatever lies flat, so the smallest turn moves it.
  // Further up it gets less light, and gold that mirrors nothing else still isn't the same all over.
  float up = dot(p, vec2(-.46, .89));
  float room = .13 + .14 * smoothstep(-.6, .7, p.y) + .80 * smoothstep(-.22, .24, up) * (1. - .45 * smoothstep(.12, .85, up));
  vec3 c = room * vec3(1., .985, .96);
  c += WARM * 2.6 * lamp(p, KEY, vec2(.07, .12), .06);
  c += COOL * 1.5 * lamp(p, STRIP, vec2(.02, .36), .04);
  c += WARM * .8 * lamp(p, vec2(.05, -.62), vec2(.45, .03), .07);
  return c * uRoom;
}
// How much light falls on something dull that faces this way
float daylight(vec3 m) { return pow(max(dot(m, vec3(-.42, .50, .757)), 0.), 1.5) * uRoom; }
float dither() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }
// Bright spots stay a picture instead of turning into white holes
vec4 shown(vec3 c) {
  if (uGlare > .5) return vec4(min(max(c - .85, 0.) * .6, 2.), 1.);
  vec3 over = max(c - .72, 0.);
  c = min(max(c, 0.), .72) + .28 * (1. - exp(-over / .28));
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  return vec4(c + dither(), 1.);
}
`;

const CARD_VERTEX = /* glsl */ `
attribute float aPart;  // 0 the front, 1 the back, 2 the cut edge
uniform float uBend;
varying float vPart;
varying vec2 vC;
varying vec3 vPos, vN, vT, vB, vEdge;
void main() {
  vPart = aPart;
  vC = vec2(position.x / 5. + .5, .5 - position.y / 7.);
  vec3 p = position;
  p.z += uBend * p.x * p.x;
  float slope = 2. * uBend * p.x;
  vN = normalMatrix * normalize(vec3(-slope, 0., 1.));
  vT = normalMatrix * normalize(vec3(1., 0., slope));
  vB = normalMatrix * vec3(0., 1., 0.);
  vEdge = normalMatrix * normal;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const CARD_FRAGMENT = /* glsl */ `
${STUDIO}
uniform sampler2D uArt, uFar, uRelief, uPlates, uBack;
uniform vec4 uPlace;   // where the relief lies: its corner and its size
uniform vec2 uFade;    // where the painting ends and the ink begins
uniform vec3 uGem;     // the color of the stone. Black: there is none
uniform float uFlat;   // 1: nothing is known about what stands where
uniform float uHolo;   // 1: printed on cold foil
uniform float uDeep;   // how far the layers are apart
uniform float uSweep;  // a light passing over it, 0 to 1
uniform float uShade;  // 1 lit, less further down in the stack
varying float vPart;
varying vec2 vC;
varying vec3 vPos, vN, vT, vB, vEdge;
const vec2 CUT = vec2(0., 0.), DEPTH = vec2(1., 0.), SLOPE_X = vec2(0., 1.), SLOPE_Y = vec2(1., 1.);
const vec2 UNITS = vec2(1000., 1400.);

float relief(vec2 c, vec2 tile, float lod) {
  float edge = exp2(lod) / 1024.;
  vec2 p = clamp((c - uPlace.xy) / uPlace.zw, edge, 1. - edge);
  return textureLod(uRelief, (p + tile) * .5, lod).r;
}
// Above the painting there is nobody, and a head that the painting cuts off ends softly
float inside(vec2 c) { return uPlace.y > .001 ? smoothstep(.0, .03, (c.y - uPlace.y) / uPlace.w) : 1.; }
float standing(vec2 c, float lod) { return relief(c, CUT, lod) * inside(c); }
vec3 painting(vec2 c) { return texture2D(uArt, vec2(c.x, c.y * 1400. / 1100.)).rgb; }

// How a stamped letter slopes at its edges
vec2 rise(sampler2D plates, vec2 c, vec3 ink, float wide, float lod) {
  vec2 e = wide / UNITS;
  return vec2(
    dot(ink, textureLod(plates, c + vec2(e.x, 0.), lod).rgb - textureLod(plates, c - vec2(e.x, 0.), lod).rgb),
    dot(ink, textureLod(plates, c + vec2(0., e.y), lod).rgb - textureLod(plates, c - vec2(0., e.y), lod).rgb));
}
float box(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}

void main() {
  vec3 v = normalize(-vPos);
  if (vPart > 1.5) {
    // Gilt edges
    vec3 m = normalize(vEdge + vB * (noise(vC * vec2(300., 420.)) - .5) * .12);
    gl_FragColor = shown(gilt(studio(reflect(-v, m))) * uShade);
    return;
  }
  float side = vPart < .5 ? 1. : -1.;
  vec2 c = side > 0. ? vC : vec2(1. - vC.x, vC.y);
  vec3 n = normalize(vN) * side, t = normalize(vT) * side, b = normalize(vB);
  vec2 P = (c - .5) * UNITS;
  float px = max(length(fwidth(P)) * .7, .001), lod = max(log2(px), 0.);
  // Hardly to be seen, but it keeps every large piece of metal from being the same all over
  vec3 uneven = t * (noise(P * .011) - .5) * .05 + b * (noise(P.yx * .009 + 7.) - .5) * .05;
  vec3 gloss = studio(reflect(-v, normalize(n + uneven * .4)));
  float graze = pow(1. - clamp(dot(n, v), 0., 1.), 5.);

  // The thin gold frame
  float d = box(P, vec2(466., 666.), 24.);
  vec2 q = abs(P) - vec2(442., 642.);
  vec2 out_ = sign(P) * (q.x > 0. && q.y > 0. ? normalize(q) : q.x > q.y ? vec2(1., 0.) : vec2(0., 1.));
  vec3 round_ = normalize(n + (t * out_.x - b * out_.y) * clamp(d / 1.5, -1., 1.) * .5 + uneven);
  float line = clamp((1.6 + px * .5 - abs(d)) / px, 0., 1.) * min(3.2 / px, 1.);

  if (side < 0.) {
    vec3 col = mix(vec3(.030, .0065, .005), vec3(.0022, .0015, .0012), smoothstep(40., 820., length(P)));
    col = col * (.5 + .6 * daylight(n)) + gloss * (.012 + graze * .3);
    float gold = textureLod(uBack, c, lod).r;
    vec2 s = rise(uBack, c, vec3(1., 0., 0.), 1.6, max(lod, .5));
    vec3 m = normalize(n + uneven + (-t * s.x + b * s.y) * .5);
    col = mix(col, gilt(studio(reflect(-v, m))), gold);
    // The three bars of the mark, in the colors of the pitches
    vec2 u = (P - vec2(0., -34.)) / 9.3;
    vec3 bar = u.x < -2. ? vec3(.78, .042, .035) : u.x < 2. ? vec3(.96, .51, .026) : vec3(.013, .25, .78);
    float mid = u.x < -2. ? -3.5 : u.x < 2. ? 0. : 3.5, top = u.x < -2. ? 1. : u.x < 2. ? -2. : -6.;
    float e = px / 9.3, on = clamp((1. - abs(u.x - mid)) / e + .5, 0., 1.) * clamp((u.y - top) / e + .5, 0., 1.) * clamp((4. - u.y) / e + .5, 0., 1.);
    col = mix(col, bar * (.35 + .5 * daylight(n)) + gloss * .04, on);
    col = mix(col, gilt(studio(reflect(-v, round_))), line);
    gl_FragColor = shown(col * uShade);
    return;
  }

  // Every layer lies at its own depth. Seen from the side, they move against each other.
  vec2 tilt = vec2(dot(v, t), -dot(v, b)) / max(dot(v, n), .35) * vec2(1., 5. / 7.) * uDeep;
  vec2 far = .5 + (c - .5) * .93 - tilt * .115, mid = c - tilt * .055, close = .5 + (c - .5) * .972;
  vec2 near = close;
  float front = 0.;
  if (uFlat < .5) {
    // The nearest parts even stand a little in front of the card
    near = close - tilt * mix(.045, -.05, relief(near, DEPTH, 1.));
    near = close - tilt * mix(.045, -.05, relief(near, DEPTH, 1.));
    front = smoothstep(.38, .84, standing(near, 0.));
  }

  vec2 key = looks(reflect(-v, n));
  vec3 col;
  // The background, and its colors where whoever stands in front would be seen twice
  float hole = uFlat < .5 ? smoothstep(.02, .30, standing(far, 3.)) : 0.;
  vec3 back = mix(painting(far), texture2D(uFar, vec2(far.x, far.y * 1400. / 1100.)).rgb, hole);
  if (uHolo > .5) {
    // Brushed from the middle outwards, like the dial of a watch: every lamp shows as two bright fans
    vec2 ray = (far - vec2(.5, .36)) * vec2(1., 1.4);
    float turn = atan(ray.y, ray.x), hair = noise(vec2(turn * 95., length(ray) * 2.)) - .5;
    hair += (noise(vec2(turn * 310., length(ray) * 5. + 9.)) - .5) * .7;
    ray = normalize(ray + .0001) * vec2(1., -1.);
    vec2 a = vec2(dot(KEY - key, ray), dot(STRIP - key, ray)) + hair * .07;
    vec2 fan = exp(-a * a / vec2(.016, .009));
    vec3 light = WARM * fan.x * .85 + COOL * fan.y * .60;
    vec3 hue = .5 + .5 * cos(6.28318 * (a.x * 1.7 + a.y * .6 + vec3(.0, .33, .67)));
    back = pow(back, vec3(1.25)) * (.16 + mix(vec3(1.), hue * 1.5, .30) * light * uRoom * 1.20 + gloss * .20) + hue * light * uRoom * .05;
  } else {
    vec2 s = uFlat < .5 ? vec2(relief(far, SLOPE_X, 0.), relief(far, SLOPE_Y, 0.)) * 2. - 1. : vec2(0.);
    back *= .58 + .50 * daylight(normalize(n + t * s.x * .55 - b * s.y * .55)) + gloss * .10;
  }
  // Darker at the top, so the number stands out
  back *= mix(.62, 1., smoothstep(.0, .24, c.y));

  // The number, stamped in gold, with whoever stands in front throwing a shadow on it
  float fall = uFlat < .5 ? smoothstep(.10, .85, standing(mid + vec2(-.020, -.022), 4.)) : 0.;
  float lies = textureLod(uPlates, far + (mid - far) * .35 + vec2(-.012, -.014), 4.).g;
  back *= (1. - .38 * fall) * (1. - .55 * smoothstep(.0, .8, lies));
  vec3 numbers = textureLod(uPlates, mid, lod).rgb;
  float number = numbers.g;
  if (number > .004) {
    vec2 s = rise(uPlates, mid, vec3(0., 1., 0.), 2.2, max(lod, 1.)) * .55 + rise(uPlates, mid, vec3(0., 1., 0.), 6., max(lod, 2.6)) * .55;
    vec3 m = normalize(n + uneven + (-t * s.x + b * s.y) * .50 + b * (clamp(numbers.b / number, 0., 1.) - .56) * .42);
    back = mix(back, gilt(studio(reflect(-v, m))) * (1. - .55 * fall), number);
  }
  float frame = line * smoothstep(.60, .67, c.y);
  back = mix(back, gilt(studio(reflect(-v, round_))) * (1. - .4 * fall), line * (1. - smoothstep(.60, .67, c.y)));
  col = back;

  if (front > .002) {
    vec3 who = painting(near);
    // Calm in a face, so it stays one, and even more along the outline, or that would shine like a wire.
    // From one to the other over some distance: thin hair lies between them, and would get outlines, too.
    float lively = smoothstep(.885, .975, relief(near, CUT, 3.2));
    float calm = mix(.12, .45, smoothstep(.62, .87, relief(near, CUT, 2.)));
    vec2 s = vec2(relief(near, SLOPE_X, 0.), relief(near, SLOPE_Y, 0.)) * 2. - 1.;
    // What is almost flat is flat. The file is compressed, and metal would show its squares
    s *= smoothstep(.04, .14, length(s));
    // Where something ends in front of something else, it's as steep as a wall, and would show every lamp as a line
    s *= mix(calm, 1., lively) * mix(1., .3, smoothstep(.3, .8, length(s)));
    if (uHolo > .5) {
      // Metal under thin color: dark where it reflects nothing, blinding where it finds a lamp
      vec3 m = normalize(n + t * s.x * .95 - b * s.y * .95);
      vec3 light = studio(reflect(-v, m));
      light = mix(min(light, .75) + max(light - .75, 0.) * .12, light / (1. + light * .30) * 1.22, lively);
      who = pow(who, vec3(1.06)) * (.36 + 1.0 * light) + max(light - 1.1, 0.) * .14;
    } else {
      vec3 m = normalize(n + t * s.x * .75 - b * s.y * .75);
      who *= .56 + .56 * daylight(m) + gloss * .10;
      who += studio(reflect(-v, m)) * .012;
    }
    col = mix(col, who, front);
  }

  // Ink from below, and everything that's printed on it
  float x = clamp((c.y - uFade.x) / (uFade.y - uFade.x), 0., 1.), ink = 1. - pow(1. - x, 1.7);
  vec3 black = INK + gloss * .006;
  col = mix(col, black, ink) + gloss * graze * .25;
  col = mix(col, gilt(studio(reflect(-v, round_))), frame);
  vec3 plate = textureLod(uPlates, c, lod).rgb;
  if (plate.r > .004) {
    vec2 s = rise(uPlates, c, vec3(1., 0., 0.), 1.8, max(lod, .7));
    vec3 m = normalize(n + uneven + (-t * s.x + b * s.y) * .34 + b * (clamp(plate.b / plate.r, 0., 1.) - .56) * .42);
    col = mix(col, gilt(studio(reflect(-v, m))), plate.r);
  }
  // Ivory. What's printed weaker is bone
  float ivory = clamp(plate.b - plate.r - plate.g, 0., 1.);
  col = mix(col, mix(vec3(.80, .66, .42), vec3(.90, .83, .66), smoothstep(.60, .95, ivory)) * (.86 + .22 * daylight(n)), ivory);

  if (uGem.r + uGem.g + uGem.b > 0.) {
    vec2 g = (P - vec2(0., 666.)) / vec2(15.2, 19.);
    float size = abs(g.x) + abs(g.y), e = px / 15.;
    col = mix(col, INK, clamp((1.7 - size) / e + .5, 0., 1.));
    vec2 facet = size < .42 ? vec2(0.) : sign(g) * .42;
    vec3 light = studio(reflect(-v, normalize(n + t * facet.x - b * facet.y)));
    float inner = .5 + .5 * smoothstep(1.1, .0, size);
    col = mix(col, uGem * (.35 + light * 1.5) * inner + light * light * .10, clamp((1. - size) / e + .5, 0., 1.));
  }

  // The passing light
  float s = c.x * .8 + (1. - c.y) * .45 - (uSweep * 2.1 - .45);
  float sweep = exp(-s * s * 46.) * step(.001, uSweep) * step(uSweep, .999);
  col += (col * .9 + GOLD * max(plate.r, number * (1. - front)) * .8 + .03) * sweep;
  gl_FragColor = shown(col * uShade);
}
`;

const PACK_VERTEX = /* glsl */ `
uniform sampler2D uFilm;
uniform float uTear;   // 0 sealed, 1 torn off, from left to right
uniform float uStrip;  // 1 for the strip at the top
varying vec2 vC;
varying vec3 vPos, vN, vT, vB;
void main() {
  vC = vec2(uv.x, 1. - uv.y);
  vec3 p = position;
  // Air has pulled the sides in, and more in the middle than at the sealed ends
  p.x *= mix(.902, .935, smoothstep(.60, .94, abs(uv.y * 2. - 1.)));
  p.z += textureLod(uFilm, (clamp(vC, .002, .998) + 1.) * .5, 0.).r * .592;
  vec3 n = vec3(0., 0., 1.), t = vec3(1., 0., 0.);
  if (uStrip > .5) {
    // Rolls up behind the finger that tears it
    float edge = (uTear * 1.12 - .06 - .5) * 5.6;
    float d = edge - p.x;
    if (d > 0.) {
      float R = .62;
      float a = min(d / R, 2.75);
      float rest = max(d - a * R, 0.);
      vec3 q = p;
      q.x = edge - R * sin(a) - rest * cos(a);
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

const PACK_FRAGMENT = /* glsl */ `
${STUDIO}
uniform sampler2D uPrint, uStamp, uFilm;
uniform float uTear, uStrip, uSweep, uGlow;
varying vec2 vC;
varying vec3 vPos, vN, vT, vB;
float film(vec2 tile) { return texture2D(uFilm, (clamp(vC, .002, .998) + tile) * .5).r; }
// Where the film turns away at the sides, it mirrors what's behind the pack: one large soft light, high up
vec3 mirrored(vec3 v, vec3 m) {
  vec3 r = reflect(-v, m);
  float behind = (1. - smoothstep(.10, .72, vC.y)) * .95 + .05;
  return mix(vec3(behind * uRoom), studio(r), smoothstep(-.92, -.30, r.z));
}
float tearLine(float x) {
  return .0835 + .0042 * sin(x * 31. + 1.) * sin(x * 13.) + .0030 * sin(x * 97.) + .0018 * sin(x * 211. + 2.);
}
void main() {
  float fine = fwidth(vC.y);
  // Pinked edges, top and bottom
  float zig = abs(fract(vC.x * 46.) - .5) * .0085;
  float here = clamp((min(vC.y, 1. - vC.y) - zig) / fine + .5, 0., 1.);
  float line = vC.y - tearLine(vC.x);
  here = min(here, clamp((uStrip > .5 ? -line : line) / fine + .5, 0., 1.));
  if (here < .02) discard;
  float torn = smoothstep(.0, .02, uTear * 1.12 - .06 - vC.x);

  float side = gl_FrontFacing ? 1. : -1.;
  vec3 n = normalize(vN), t = normalize(vT), b = normalize(vB), v = normalize(-vPos);
  vec2 slope = vec2(film(vec2(0., 0.)), film(vec2(1., 0.))) * 2. - 1.;
  float fold = film(vec2(0., 1.));
  // Pressed ribs in the sealed ends
  float end = max(smoothstep(.0640, .0610, vC.y), smoothstep(.9360, .9390, vC.y));
  float rib = vC.x * 74.;
  slope = mix(slope, vec2(cos(rib * 6.28318) * (1. - smoothstep(.25, .6, fwidth(rib))) * .52, slope.y * .3), end);
  float grain = noise(vC * vec2(420., 690.)) - .5;
  vec3 m = normalize(n * sqrt(max(1. - dot(slope, slope), .05)) + t * (slope.x + grain * .015) + b * (slope.y + grain * .015)) * side;
  vec3 light = mirrored(v, m);
  float graze = pow(1. - clamp(dot(m, v), 0., 1.), 5.);

  vec3 print = texture2D(uPrint, vC).rgb;
  float stamp = texture2D(uStamp, vC).r;
  // Color on metal, under a clear film
  float open = mix(.45, 1.12, smoothstep(.15, .62, fold));
  vec3 col = print * (.30 + .42 * daylight(m) + .40 * light) * open + light * (.030 + graze * .55);
  vec2 e = 1.6 / vec2(1000., 1640.);
  vec2 s = vec2(
    texture2D(uStamp, vC + vec2(e.x, 0.)).r - texture2D(uStamp, vC - vec2(e.x, 0.)).r,
    texture2D(uStamp, vC + vec2(0., e.y)).r - texture2D(uStamp, vC - vec2(0., e.y)).r);
  vec3 gold = GOLD * mirrored(v, normalize(m + (-t * s.x + b * s.y) * .35)) * 1.15 * mix(.6, 1., open);
  col = mix(col, gold, stamp);
  // The ends are pressed flat: black film, with light on every rib
  col = mix(col, INK * 2. + light * light * .085 * vec3(1., .90, .72), end * (1. - stamp));

  if (side < 0.) col = vec3(.52, .51, .50) * light * .9 + .01;  // the bare inside
  float rim = abs(line);
  col = mix(col, vec3(.80, .77, .70) * (.35 + .5 * light), smoothstep(.0040, .0018, rim) * torn);  // torn film is white
  col += vec3(1., .66, .28) * uGlow * smoothstep(.085, .0, line) * (1. - uStrip) * .7;

  float pass = vC.x * .8 + (1. - vC.y) * .5 - (uSweep * 2.2 - .45);
  float sweep = exp(-pass * pass * 40.) * step(.001, uSweep) * step(uSweep, .999);
  col += (col * .8 + GOLD * stamp * 1.1 + .05) * sweep;
  gl_FragColor = shown(col);
  gl_FragColor.a = here;
}
`;

const WALL_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

/** A dark wall far behind: a pool of light in the colors of the painting, the shadow of what floats in
 *  front of it, and the light that comes from behind a rare card. */
const WALL_FRAGMENT = /* glsl */ `
${STUDIO}
uniform sampler2D uColors, uNext;
uniform float uMix;
uniform vec4 uBody;    // what floats in front: where, and half its size
uniform float uTurn;   // and how it's turned
uniform float uSoft;   // the further away, the softer its shadow
uniform float uDark;
uniform float uPower, uRays, uPrism;
uniform vec3 uColor;
uniform float uWarm;   // how much lamplight is in that color
varying vec2 vAt;
// Bicubic, or the few pixels of the small picture show as diamonds
vec3 colors(sampler2D map, vec2 uv) {
  vec2 size = vec2(48.), st = uv * size - .5, f = fract(st), i = floor(st);
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w12 = w1 + w2, p0 = (i - .5) / size, p12 = (i + .5 + w2 / w12) / size, p3 = (i + 2.5) / size;
  return (texture2D(map, vec2(p12.x, p0.y)).rgb * w12.x * w0.y + texture2D(map, vec2(p0.x, p12.y)).rgb * w0.x * w12.y + texture2D(map, p12).rgb * w12.x * w12.y + texture2D(map, vec2(p3.x, p12.y)).rgb * w3.x * w12.y + texture2D(map, vec2(p12.x, p3.y)).rgb * w12.x * w3.y)
    / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}
float box(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size + r;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
}
void main() {
  vec2 uv = vec2(.5) + vec2(vAt.x, -vAt.y) / 21.;
  vec3 art = colors(uColors, uv);
  if (uMix > 0.) art = mix(art, colors(uNext, uv), uMix);
  art = mix(vec3(dot(art, vec3(.3, .59, .11))), art, 1.15);
  float d = length(vAt * vec2(.92, .74) - vec2(-.6, .7));
  float pool = exp(-d * d / 26.);
  vec3 col = (art * .085 + .0065) * mix(.04, 1., pool) * uRoom;
  // Its shadow, down to the right: the lamps are up on the left
  float co = cos(uTurn), si = sin(uTurn);
  vec2 p = mat2(co, -si, si, co) * (vAt - uBody.xy);
  float shape = box(p - vec2(.42, -.62), uBody.zw, .3);
  col *= 1. - uDark * .88 * smoothstep(uSoft, -uSoft * .8, shape);
  if (uPower + uRays > .003) {
    float off = max(box(p, uBody.zw, .3), 0.), a = atan(p.y, p.x);
    vec3 tint = mix(mix(uColor, vec3(1., .86, .66), uWarm), .55 + .45 * cos(6.28318 * (a / 6.28318 * 2. + uTime * .04 + vec3(0., .33, .67))), uPrism);
    float beams = pow(.5 + .5 * sin(a * 9. + uTime * .20 + sin(a * 4. - uTime * .13) * 1.3), 3.) * .6 + pow(.5 + .5 * sin(a * 23. - uTime * .16 + sin(a * 5. + uTime * .09)), 5.) * .55;
    col += tint * (exp(-off * 3.2) * .75 + exp(-off * .95) * .10) * uPower;
    col += tint * beams * exp(-off * .60) * uRays * .20;
  }
  if (uGlare > .5) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  gl_FragColor = shown(col);
  gl_FragColor.rgb += dither() * 1.5;
}
`;

/** Torn gold leaf, thrown up and falling. */
const FLAKE_VERTEX = /* glsl */ `
attribute vec3 aFrom, aSpeed, aSpin;
attribute float aSize;
uniform float uT;
varying vec2 vAt;
varying vec3 vN, vPos;
varying float vFade, vSeed;
mat3 turn(vec3 a) {
  vec3 s = sin(a), c = cos(a);
  return mat3(c.y * c.z, s.x * s.y * c.z - c.x * s.z, c.x * s.y * c.z + s.x * s.z, c.y * s.z, s.x * s.y * s.z + c.x * c.z, c.x * s.y * s.z - s.x * c.z, -s.y, s.x * c.y, c.x * c.y);
}
void main() {
  // So light that the air stops it at once. Then it sways down.
  float gone = (1. - exp(-uT * 2.1)) / 2.1;
  vec3 at = aFrom + aSpeed * gone + vec3(sin(uT * 2.3 + aSpin.x * 3.) * .30 * uT * .5, -.62 * uT * uT, 0.);
  mat3 r = turn(aSpin * (uT * 1.3 + 1.));
  vec3 bent = vec3(position.xy * vec2(1., 1.35), (position.x * position.x - position.y * position.x) * .7) * aSize;
  vec4 mv = modelViewMatrix * vec4(at + r * bent, 1.);
  vAt = position.xy;
  vSeed = aSpin.x + aSpin.y;
  vN = normalMatrix * (r * normalize(vec3(-position.x * 2.2 + position.y, position.x * 1.4, 1.)));
  vPos = mv.xyz;
  vFade = smoothstep(.0, .05, uT) * (1. - smoothstep(1.7, 2.8, uT));
  gl_Position = projectionMatrix * mv;
}
`;

const FLAKE_FRAGMENT = /* glsl */ `
${STUDIO}
uniform vec3 uTint;    // some of it isn't gold, but has this color
uniform float uTinted; // how much of it, 0 to 1
varying vec2 vAt;
varying vec3 vN, vPos;
varying float vFade, vSeed;
void main() {
  float a = atan(vAt.y, vAt.x);
  float ragged = .30 + .13 * noise(vec2(a * 1.3 + vSeed * 7., vSeed)) + .06 * noise(vec2(a * 5. + vSeed, 3.));
  if (length(vAt) > ragged) discard;
  vec3 v = normalize(-vPos), n = normalize(vN);
  if (dot(n, v) < 0.) n = -n;
  vec3 light = studio(reflect(-v, n));
  light = light * light * 1.3 + .03;
  gl_FragColor = shown(fract(vSeed * 3.7) < uTinted ? light * uTint * 1.25 : gilt(light));
  gl_FragColor.a = vFade;
  if (uGlare > .5) gl_FragColor.rgb *= vFade;
}
`;

/** Dust in the light of the lamps, hardly moving */
const DUST_VERTEX = /* glsl */ `
attribute float aSeed;
uniform float uTime, uRoom, uGlare, uPixels;
varying float vLight;
void main() {
  vec3 p = position;
  float t = uTime * .05 + aSeed * 40.;
  p += vec3(sin(t * 1.7), cos(t * 1.1) + mod(uTime * .06 * (.4 + aSeed) + aSeed * 9., 9.) - 4.5, sin(t * .9)) * vec3(.7, 1., .5);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  float near = smoothstep(9., 2.5, -mv.z);
  vLight = (.10 + .16 * pow(.5 + .5 * sin(uTime * (.5 + aSeed) + aSeed * 60.), 3.)) * uRoom * mix(1., .4, near) * smoothstep(4.5, 3., abs(p.y)) * (1. - uGlare);
  gl_PointSize = uPixels * (.028 + .05 * aSeed * aSeed) * mix(1., 3.4, near) / -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const DUST_FRAGMENT = /* glsl */ `
precision highp float;
varying float vLight;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  gl_FragColor = vec4(vec3(1., .86, .62) * vLight * smoothstep(1., .55, d), 1.);
}
`;

const SCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`;

const BLUR_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uFrom;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uFrom, vUv).rgb * .19648;
  c += (texture2D(uFrom, vUv + uStep * 1.41177).rgb + texture2D(uFrom, vUv - uStep * 1.41177).rgb) * .29691;
  c += (texture2D(uFrom, vUv + uStep * 3.29412).rgb + texture2D(uFrom, vUv - uStep * 3.29412).rgb) * .09447;
  c += (texture2D(uFrom, vUv + uStep * 5.17647).rgb + texture2D(uFrom, vUv - uStep * 5.17647).rgb) * .01038;
  gl_FragColor = vec4(c, 1.);
}
`;

/** The glow around everything that dazzles, on top of the picture */
const GLOW_FRAGMENT = /* glsl */ `
precision highp float;
uniform sampler2D uClose, uWide;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uClose, vUv).rgb * .55 + texture2D(uWide, vUv).rgb * vec3(1., .88, .74) * .95;
  gl_FragColor = vec4(1. - exp(-c), 1.);
}
`;

export const CARD_SHADER = { vertexShader: CARD_VERTEX, fragmentShader: CARD_FRAGMENT };
export const PACK_SHADER = { vertexShader: PACK_VERTEX, fragmentShader: PACK_FRAGMENT };
export const WALL_SHADER = { vertexShader: WALL_VERTEX, fragmentShader: WALL_FRAGMENT };
export const FLAKE_SHADER = { vertexShader: FLAKE_VERTEX, fragmentShader: FLAKE_FRAGMENT };
export const DUST_SHADER = { vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT };
export const BLUR_SHADER = { vertexShader: SCREEN_VERTEX, fragmentShader: BLUR_FRAGMENT };
export const GLOW_SHADER = { vertexShader: SCREEN_VERTEX, fragmentShader: GLOW_FRAGMENT };
