// Skyscrapers that the player orders. grammar.js designs them; here they are drawn and grow. Every box, pane and plant knows the
// second in which it appears, and the graphics card works out where it is now, so a growing tower costs the processor nothing but
// a few numbers per frame. A finished tower is four draw calls.
import * as THREE from 'three'
import { clamp, lerp, seeded, smoothstep } from '../core/noise.js'
import { BOX_STRIDE, BUILD_TIME, design, PANE_STRIDE, PLANT_STRIDE, PLINTH, PLOTS, stages, STYLES } from './grammar.js'
export { PLOTS, STYLES }

const NEAR = { low: 200, medium: 350, high: 600 } // Metres up to which the fine parts are drawn.
const DONE = 1e6, ROWS = 8, tellBox = ({ name, floors, height, cost, style }) => ({ name, floors, height, cost, style })

// ---- shaders ----
const PLACE = /* glsl */`
attribute vec4 iPlace, iSize, iTurn, iKind; // middle + second of birth, half size + seconds it takes, rotation, way + second it goes + colour + material
uniform float uClock, uFar; uniform vec4 uStage; uniform vec3 uEyeAt; // uStage: height of the core, the facade, the crane mast and the lit floors
vec3 boxHalf;
vec3 turnBy(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float settle(float p) { float q = p - 1.; return 1. + q * q * (2.1 * q + 1.1); } // 0 to 1, a little too far and back.
vec3 placeBox(vec3 corner, bool shade) {
  int way = int(iKind.x + .5); float p = clamp((uClock - iPlace.w) / abs(iSize.w), 0., 1.), gone = clamp((iKind.y - uClock) / .6, 0., 1.), s = settle(p), cut = 1e7;
  vec3 at = iPlace.xyz, h = iSize.xyz; bool show = uClock >= iPlace.w && gone > 0.;
  if (way == 1) { at.y += (1. - s) * 4.5 + (1. - gone) * 3.; h.xz *= min(1., settle(min(1., p * 1.9))) * gone; }
  else if (way == 2) { float foot = at.y - h.y; h.y *= s * gone; at.y = foot + h.y; }
  else if (way == 3) { float e = pow(1. - p, 3.); at += turnBy(iTurn, vec3(0., 0., 1.)) * e * 10. + vec3(0., e * 2.5, 0.); h *= smoothstep(0., .2, p); }
  else if (way == 4) { float foot = at.y - h.y; h *= s * gone; at.y = foot + h.y; }
  else if (way == 5) cut = uStage.x;
  else if (way == 6) cut = uStage.y;
  else if (way == 7) cut = uStage.z;
  else if (way == 8) { at.y += uStage.x; h *= s * gone; }
  else if (way == 9) at.y -= (1. - p * p * (3. - 2. * p)) * (at.y - 2.);
  else if (way == 10) { cut = uStage.y; show = show && shade; }
  if (iKind.w > 31.5) { float k = 1. - smoothstep(uFar * .5, uFar * .95, distance(at, uEyeAt)); h.xz *= k; if (k <= 0.) show = false; }
  vec3 spot = at + turnBy(iTurn, corner * h);
  if (cut < 1e6) { float foot = at.y - abs(turnBy(iTurn, vec3(0., h.y, 0.)).y); if (foot >= cut) show = false; spot.y = min(spot.y, cut); }
  boxHalf = h; return show ? spot : vec3(0.);
}`
// From far away the depth of a picture is coarse. Outer parts come a touch towards the eye, along the line of sight, so they stay in front of the glass.
const NUDGE = /* glsl */`#include <project_vertex>
  if (iSize.w > 0.) { mvPosition.xyz *= 1. - .0019 * smoothstep(120., 1400., -mvPosition.z); gl_Position = projectionMatrix * mvPosition; }`
const SHARED = /* glsl */`
uniform sampler2D uNoise; uniform float uNight, uTime; uniform vec4 uStage;
float hash(float n) { return fract(sin(n * 78.233 + 1.7) * 43758.5453); }
/** A line of half width w at distance d, f metres to a pixel: thin lines fade instead of flickering. */
float bar(float d, float w, float f) { float k = max(w, f * .5); return clamp((k - d) / f + .5, 0., 1.) * min(1., w / k); }`

const FRAME_LINKS = /* glsl */`varying vec3 vSpot, vFace; flat varying vec3 vHalf, vTone, vAxis; flat varying vec4 vTurn; flat varying float vStuff;`
const FRAME_BODY = /* glsl */`
  vec3 transformed = placeBox(position, false); vSpot = transformed; vFace = position * boxHalf; vHalf = boxHalf; vAxis = normal; vTurn = iTurn; vStuff = mod(iKind.w, 32.);
  vTone = pow(vec3(floor(iKind.z / 65536.), mod(floor(iKind.z / 256.), 256.), mod(iKind.z, 256.)) / 255., vec3(2.2));`
const FRAME_COLOUR = /* glsl */`
  int stuff = int(vStuff + .5); vec3 tone = vTone, glowing = vec3(0.); float rough = .5, metal = 0.;
  vec2 flatAt = abs(vAxis.y) > .5 ? vSpot.xz : abs(vAxis.x) > .5 ? vec2(vFace.z, vSpot.y) : vec2(vFace.x, vSpot.y);
  float f = max(1e-4, max(fwidth(flatAt.x), fwidth(flatAt.y))), fine = 1. - smoothstep(.03, .16, f);
  vec4 grain = texture2D(uNoise, flatAt * .21), broad = texture2D(uNoise, flatAt * .023 + .37), streak = texture2D(uNoise, vec2(flatAt.x * .31, flatAt.y * .013));
  if (stuff == 0) { rough = .93; tone *= .74 + .3 * grain.r + .22 * broad.g; tone *= 1. - .22 * streak.b - .3 * bar(abs(fract(flatAt.y / 1.9) - .5) * 1.9, .012, f); }
  else if (stuff == 1) { rough = .42 + .12 * grain.r; tone *= .94 + .1 * broad.r; }
  else if (stuff == 2) { rough = .24 + .16 * grain.g; metal = .92; }
  else if (stuff == 3) { // Cut stone in courses.
    rough = .78; float row = floor(flatAt.y / .95); vec2 cell = vec2(flatAt.x / 1.5 + .5 * mod(row, 2.), flatAt.y / .95), q = abs(fract(cell) - .5); float tint = hash(floor(cell.x) * 3.1 + row * 17.3);
    tone *= (.86 + .2 * grain.r + .1 * broad.g) * (1. + (tint - .5) * .13 * fine) * (1. - .34 * max(bar((.5 - q.x) * 1.5, .009, f), bar((.5 - q.y) * .95, .009, f)));
  } else if (stuff == 4) { rough = .26 + .2 * grain.g; metal = .95; tone *= .85 + .3 * broad.r; }
  else if (stuff == 5) { glowing = vTone * uNight * 3.6; tone = mix(vec3(.55), vTone, .4); rough = .3; }
  else if (stuff == 6) { float along = abs(vAxis.y) > .5 ? flatAt.x : flatAt.y; float board = floor(along / .16); tone *= (.72 + .3 * hash(board * 1.7) * fine + .25 * grain.b) * (1. - .5 * bar(abs(fract(along / .16) - .5) * .16 - .074, .004, f)); rough = .6; }
  else if (stuff == 7) { float k = fract(flatAt.y / .24); tone *= mix(mix(.3, 1.15, smoothstep(0., .9, k)), .72, smoothstep(.04, .16, f)); rough = .5; metal = .4; }
  else if (stuff == 8) { tone *= .5 + .8 * grain.g + .3 * broad.r; rough = 1.; }
  else if (stuff == 9) { vec2 cell = flatAt / vec2(1.2, .6); cell.x += .5 * mod(floor(cell.y), 2.); vec2 q = .5 - abs(fract(cell) - .5); float tint = hash(floor(cell.x) * 7.7 + floor(cell.y) * 3.3);
    tone *= (.82 + .22 * grain.r + .16 * broad.g) * (1. + (tint - .5) * .16 * fine) * (1. - .4 * max(bar(q.x * 1.2, .006, f), bar(q.y * .6, .006, f))); rough = .72; }
  else if (stuff == 10) { float rib = fract(vFace.x / .22); tone *= .8 + .25 * mix(smoothstep(.1, .3, rib) * smoothstep(.9, .7, rib), .6, smoothstep(.04, .14, f)); tone = mix(tone, vec3(.75), step(vHalf.y - .34, vFace.y) * .85); rough = .5; }
  else if (stuff == 11) { rough = .85; tone *= .8 + .3 * grain.r; }
  else if (stuff == 12) { glowing = vTone * mix(1.1, 3.2, uNight); }
  else if (stuff == 13) { tone *= .55 + .7 * grain.g + .35 * broad.r; rough = 1.; }
  // Light from the lobby on the paving, lamps at the foot of the upper parts, and the floodlights of the building site.
  vec3 warm = vec3(1., .68, .38);
  if (uNight > .01) {
    float away = length(max(abs(vSpot.xz - uBody.xy) - uBody.zw, 0.));
    if (vSpot.y < 9.) glowing += tone * warm * uNight * (abs(vAxis.y) > .5 ? 1.5 * exp(-away * .5) : .35 * exp(-max(0., vSpot.y - 1.) * .25));
    for (int i = 0; i < 3; i++) { float up = vSpot.y - uFlood[i]; if (up > -.2) glowing += tone * warm * uNight * uFlood.w * exp(-max(0., up) * .16) * .9; }
    if (uWork > 0.) glowing += tone * vec3(1., .88, .7) * uNight * uWork * .34 * exp(-abs(vSpot.y - uStage.x + 5.) * .09);
  }
  diffuseColor.rgb = tone;`
// The last two centimetres of every edge turn towards the next face, so edges catch the light as they do on real metal and stone.
const FRAME_EDGE = /* glsl */`{ float near = fwidth(vFace.x) + fwidth(vFace.y) + fwidth(vFace.z);
    if (near < .04) { vec3 over = clamp(1. - (vHalf - abs(vFace)) / .022, 0., 1.) * (1. - abs(vAxis)) * sign(vFace) * smoothstep(.04, .01, near); normal = normalize(normal + normalMatrix * turnBy(vTurn, over)); } }`

const PANE_VERTEX = /* glsl */`
attribute vec4 iA, iB, iC, iD, iRoom; uniform float uClock; uniform vec3 uEyeAt;
varying vec2 vAt; varying vec3 vRay, vSpot; flat varying vec4 vPane, vRoom; flat varying vec3 vSide, vRise;
vec3 paneNormal;
vec3 placePane(vec2 k) {
  float type = mod(iB.w, 16.), lift = floor(iB.w / 16. + .01), p = clamp((uClock - iA.w) / (lift > .5 ? 3.2 : 1.5), 0., 1.), e = pow(1. - p, 3.);
  vec3 side = iB.xyz - iA.xyz, rise = iD.xyz - iA.xyz; float w = length(side), h = length(rise); vec3 R = side / w, N = normalize(cross(side, rise)), U = cross(N, R);
  vec3 mid = (iA.xyz + iB.xyz + iC.xyz + iD.xyz) * .25, spot = mix(mix(iA.xyz, iB.xyz, k.x), mix(iD.xyz, iC.xyz, k.x), k.y); bool show = uClock >= iA.w;
  if (type > 5.5) { show = show && uClock < 4.4; spot = mix(mid, spot, smoothstep(0., .5, p)); }
  else if (lift > .5) spot.y -= (1. - p * p * (3. - 2. * p)) * (iA.y - 2.);
  else spot = mix(mid, spot, smoothstep(0., .2, p)) + N * e * 10. + vec3(0., e * 2.5, 0.);
  vAt = k * vec2(w, h); vPane = vec4(w, h, iC.w, type); vRoom = vec4(iRoom.xyz, iA.y); vSpot = spot; paneNormal = N;
  vec3 ray = spot - uEyeAt; vRay = vec3(dot(ray, R), dot(ray, U), dot(ray, N)); vSide = normalMatrix * R; vRise = normalMatrix * U;
  return show ? spot : vec3(0.);
}`
const PANE_COLOUR = /* glsl */`
  float w = vPane.x, h = vPane.y, seed = vPane.z; int type = int(vPane.w + .5); vec2 at = vAt, f2 = max(fwidth(vAt), vec2(1e-4)); float f = max(f2.x, f2.y);
  float close = 1. - smoothstep(.07, .24, f), calm = smoothstep(.5, 2.2, f); // Close enough for rooms; so far that single panes must not stand out.
  float high = uFacade.x, open = h - high, solid = 0., rough = .05 + .05 * hash(seed * 3.3), metal = .35, keen = 1.; vec3 hard = uFrame, inside = vec3(0.), mirror = uGlass * mix(.82 + .36 * hash(seed * 5.1), 1., calm) * (1. - .55 * uNight);
  vec3 d = normalize(vRay); d.z = min(d.z, -.02); d.xy += step(abs(d.xy), vec2(1e-4)) * 1e-4;
  float tall = open, deep = 5. + 3. * hash(vRoom.z * 4.7), wide = vRoom.y; vec3 q = vec3(vRoom.x + at.x, at.y, 0.);
  // Which rooms are lit: more of them as it gets dark, never all. When the tower is finished the light comes up floor by floor.
  float wave = uStage.w - vRoom.w, on = step(hash(vRoom.z * 7.7 + .3) + .02, uFacade.w * smoothstep(0., .9, uNight) + .09) * step(0., wave), flash = step(0., wave) * exp(-wave * .07) * step(uStage.w, 9e5);
  on = max(on, flash); // While it is built, work lamps burn behind the newest glass.
  on = max(on, step(uStage.w, 0.) * step(hash(vRoom.z * 5.3), .5) * exp(-max(0., uStage.y - vRoom.w) * .035)); float chill = hash(vRoom.z * 3.9); vec3 lamp = chill < uFacade.z ? mix(vec3(1., .52, .20), vec3(1., .72, .42), hash(chill * 31.)) : mix(vec3(1., .92, .80), vec3(.70, .86, 1.), hash(chill * 17.));
  float bright = hash(vRoom.z * 2.3); lamp *= mix(.5, 1.25, uNight) * (.22 + 1.15 * bright * bright); float day = (1. - uNight) * .30 + .008;
  if (type == 1) { on = step(0., wave) * (.55 + .45 * uNight); lamp = vec3(1., .74, .46) * 1.5; tall = h - .35; deep = 8.; } else if (type == 5) tall = h;
  if (type == 0 || type == 4 || type == 5 || type == 1) {
    vec3 wallTone = mix(vec3(.66, .62, .55), vec3(.50, .55, .60), hash(vRoom.z * 3.1)) * (.75 + .4 * hash(vRoom.z * 9.7));
    vec3 average = wallTone * day * .34 + lamp * on * wallTone * .62;
    inside = average;
    if (close > .01 && uFancy > .5) {
      float tx = ((d.x > 0. ? wide : 0.) - q.x) / d.x, ty = ((d.y > 0. ? tall : 0.) - q.y) / d.y, tz = -deep / d.z, t = min(tx, min(ty, tz)); vec3 p = q + d * t, c = wallTone; float shine = 0.;
      if (type == 1) {
        float mid = abs(p.x - wide * .5);
        if (t == tz) { // Lifts between walls of stone, timber behind the desk.
          float slab = floor(p.x / 1.3); c = vec3(.58, .50, .41) * (.8 + .35 * hash(slab * 1.9)) * (1. - .5 * bar(abs(fract(p.x / 1.3) - .5) * 1.3 - .63, .012, f * 2.)); if (mid < 2.6) c = vec3(.40, .22, .11) * (.55 + .7 * step(.35, fract(p.x / .2)));
          float door = abs(mod(mid, 2.4) - 1.2); if (mid > 3.2 && p.y < 2.7 && door < .75) { c = vec3(.75, .68, .55); if (door < .62 && p.y < 2.5) c = vec3(.34, .35, .36) * (.7 + .5 * p.y / 2.5) * step(.02, door); }
          shine = bar(abs(p.y - 3.3), .05, f * 2.) * .8 + bar(abs(p.y - tall + .12), .1, f * 2.) * .6;
        } else if (t == ty && d.y > 0.) { c = vec3(.72, .66, .58); shine = step(abs(fract(-p.z / 2.) - .5), .05) * step(.4, abs(fract(p.x / 3.2) - .5) + .32); }
        else if (t == ty) { c = vec3(.42, .38, .33) * (.9 + .2 * step(.5, fract((floor(p.x / 1.2) + floor(p.z / 1.2)) * .5))); c += vec3(.5, .36, .2) * exp(p.z * .35) * .25; }
        else c = vec3(.55, .48, .40);
        float t3 = 3. / -d.z; vec3 g = q + d * t3; // Hanging lamps, then the desk.
        float t4 = 5. / -d.z; vec3 k = q + d * t4; if (t4 < t && abs(k.x - wide * .5) < 1.9 && k.y < 1.15) { c = k.y > 1.05 ? vec3(.85) : vec3(.36, .33, .30); shine = k.y < .14 ? 1.2 : 0.; p = k; }
        if (t3 < t) { float n = floor(g.x / 1.15), y = tall - 1.1 - 1.7 * hash(n * 2.7), r = length(vec2(g.x - (n + .5) * 1.15, g.y - y)); shine += smoothstep(.19, .12, r) * 2.4 + exp(-r * 5.) * .35; if (abs(g.x - (n + .5) * 1.15) < .012 && g.y > y) c *= .4; }
      } else {
        vec2 grid = fract(vec2(p.x / 1.9, -p.z / 2.3));
        if (t == tz) { float door = abs(p.x - wide * (.25 + .5 * hash(vRoom.z * 6.1))); c *= .92; if (door < .48 && p.y < 2.1) c = wallTone * .45; else if (type != 4 && hash(vRoom.z * 8.9) > .5 && p.y < 2. && fract(p.x / 2.6) > .35) c = mix(vec3(.30, .19, .12), vec3(.62, .55, .48), step(.5, hash(floor(p.x * 7.) + floor(p.y * 2.9) * 13. + vRoom.z * 40.))) * (.5 + .5 * step(.12, fract(p.y * 2.9))); else if (type == 4 && abs(p.y - 1.6) < .42 && fract(p.x / 2.2) > .55) c = .25 + .6 * vec3(hash(vRoom.z * 11.), hash(vRoom.z * 12.), hash(vRoom.z * 13.)); }
        else if (t == ty && d.y > 0.) { c = vec3(.74); if (type != 4) shine = step(abs(grid.x - .5), .16) * step(abs(grid.y - .5), .34); else shine = step(length(vec2(p.x - wide * .5, p.z + 2.)), .32); }
        else if (t == ty) c = mix(vec3(.20, .21, .23), vec3(.36, .25, .16), type == 4 ? 1. : step(.7, hash(vRoom.z * 2.9)));
        else c *= .8;
        // One row of furniture, and sometimes somebody at the window.
        float t2 = (1.5 + hash(vRoom.z * 5.9) * 1.3) / -d.z; vec3 k = q + d * t2;
        if (t2 < t) {
          float unit = 1.75, n = floor(k.x / unit), x = fract(k.x / unit) - .5, pick = hash(n * 3.7 + vRoom.z * 50.); bool hit = false; vec3 thing = vec3(.10, .095, .09);
          if (type == 4) { hit = k.y < .78 && abs(x) < .44 && pick > .35 || k.y < 1.5 && length(vec2(x - .1, k.y - 1.35) * vec2(1., 1.)) < .13 && pick > .7; if (hit) thing = mix(vec3(.34, .24, .18), vec3(.22, .28, .30), pick); if (k.y > 1.15 && hit) { thing = vec3(.9, .7, .45); shine += on * .7; } }
          else { hit = abs(k.y - .72) < .035 && pick > .15 || k.y < .72 && abs(abs(x) - .4) < .02 && pick > .15; if (pick > .3 && abs(x + .12) < .15 && k.y > .82 && k.y < 1.16) { hit = true; thing = vec3(.05) + vec3(.10, .2, .3) * on * step(abs(x + .12), .135); } if (pick > .45 && abs(x - .2) < .11 && k.y < 1.08 && k.y > .42) { hit = true; thing = vec3(.07, .08, .1); } }
          if (pick > .93 && (length(vec2(x * unit - .3, k.y - 1.62)) < .11 || abs(x * unit - .3) < .2 - .05 * step(k.y, .8) && k.y < 1.48)) { hit = true; thing = mix(vec3(.06, .07, .1), vec3(.3, .26, .22), hash(n)); }
          if (hit) { c = thing; p = k; }
        }
      }
      vec3 seen = c * (day * (.06 + .8 * exp(p.z * .42)) + lamp * on * (.34 + .5 * clamp(p.y / tall, 0., 1.)) * (1. + .2 * p.z / deep)) + lamp * shine * max(on, type == 1 ? .4 : 0.) * (type == 1 ? 1.7 : 1.3);
      // Blinds, or curtains in the flats.
      if (type == 4) { float edge = min(q.x, wide - q.x), cloth = .25 + .5 * hash(vRoom.z * 6.7); if (edge < cloth && at.y < tall) { float fold = .75 + .25 * sin(q.x * 42.); seen = mix(vec3(.78, .74, .66), vec3(.55, .40, .33), step(.7, hash(vRoom.z * 1.9))) * fold * (day * .55 + lamp * on * .5); } }
      else if (type != 1) { float down = hash(seed * 4.1) < .34 ? hash(seed * 6.3) * .75 * tall : 0.; if (at.y > tall - down) seen = vec3(.74, .73, .70) * (day * .5 + lamp * on * .42) * (.82 + .18 * step(.3, fract(at.y / .09)) * close + .1 * (1. - close)); }
      inside = mix(average, seen, close);
    }
    inside = mix(inside, wallTone * day * .3 + mix(vec3(1., .74, .46), vec3(1.), .25) * uFacade.w * .32 * smoothstep(0., .9, uNight) * step(0., wave) + flash * lamp * .5, calm * .8);
  }
  float edgeX = min(at.x, w - at.x);
  if (type == 0 || type == 4) {
    float strip = clamp((at.y - open) / f2.y + .5, 0., 1.), line = bar(edgeX, .035, f2.x); float n = max(1., floor(w / uFacade.y + .5)), s = w / n; line = max(line, bar(abs(fract(at.x / s + .5) - .5) * s, .028, f2.x));
    line = max(line, max(bar(abs(at.y - open), .04, f2.y), bar(at.y, .09, f2.y))); if (type == 0) line = max(line, bar(abs(at.y - open * .30), .02, f2.y) * .8);
    hard = mix(uStrip, uFrame, line); solid = max(strip, line); rough = mix(mix(rough, .16, strip), .38, line); metal = mix(.35, .6, line);
  } else if (type == 1) {
    float line = max(bar(edgeX, .05, f2.x), max(bar(at.y, .12, f2.y), max(bar(abs(at.y - 3.2), .04, f2.y), bar(h - at.y, .35, f2.y)))); hard = uFrame; solid = line; rough = mix(.045, .35, line); metal = .8; mirror *= .55;
  } else if (type == 2) { float k = fract(at.y / .3); hard = uFrame * mix(mix(.22, .9, smoothstep(0., .85, k)), .55, smoothstep(.05, .2, f)); solid = 1.; rough = .5; metal = .5; hard *= 1. - .5 * bar(edgeX, .04, f2.x); }
  else if (type == 3) { // The lantern on top: ribbed glass with light behind it.
    float line = max(bar(edgeX, .05, f2.x), bar(abs(fract(at.y / 1.7) - .5) * 1.7, .03, f2.y)), rib = .8 + .2 * mix(sin(at.x * 38.), 0., smoothstep(.03, .1, f)); solid = line; hard = uFrame; metal = .8; rough = mix(.14, .35, line); mirror = uGlass * 1.15;
    inside = vec3(.5, .58, .62) * day * .7 * rib + mix(vec3(1., .80, .52), vec3(.80, .91, 1.), step(uFacade.z, .5)) * uNight * (1.5 - 1.1 * at.y / h) * rib * .95 * step(0., wave);
  } else if (type == 5) { // Tall sash windows with bronze panels between the floors.
    float strip = clamp((high - at.y) / f2.y + .5, 0., 1.), side = clamp((.36 - edgeX) / f2.x + .5, 0., 1.), line = max(bar(abs(edgeX - .40), .045, f2.x), max(bar(abs(at.y - high), .06, f2.y), max(bar(h - at.y, .07, f2.y), bar(abs(at.x - w * .5), .03, f2.x)))); line = max(line, bar(abs(at.y - high - (h - high) * .52), .035, f2.y));
    float x = abs(at.x - w * .5), zig = abs(fract((at.y * 1.6 + x * 2.2)) - .5), rays = mix(.62 + .75 * smoothstep(.1, .3, zig), 1., smoothstep(.03, .12, f));
    hard = mix(mix(uStrip * rays * 1.5, uFrame, line), uFrame * .7, side * (1. - strip)); solid = max(max(strip, line), side); rough = .34; metal = .75; inside *= 1. - side;
  } else if (type == 6) { // The pit: earth walls and a concrete floor, seen through a flat pane.
    float tx = ((d.x > 0. ? vRoom.y : 0.) - q.x) / d.x, ty = ((d.y > 0. ? h : 0.) - q.y) / d.y, tz = -5.5 / d.z, t = min(tx, min(ty, tz)); vec3 p = q + d * t; vec4 rock = textureLod(uNoise, (t == tz ? p.xy : vec2(p.x + p.y, p.z * 2.)) * .13, 1.);
    vec3 c = vec3(.20, .135, .08) * (.5 + .9 * rock.g) * (1. + .1 * p.z); if (t == tz) { c = vec3(.34, .33, .31) * (.7 + .5 * rock.r); vec2 mesh = abs(fract(p.xy / .6) - .5) * .6; c *= 1. - .55 * max(bar(mesh.x, .02, f * 1.5), bar(mesh.y, .02, f * 1.5)); } else if (p.z > -2.6) c = mix(c, vec3(.26, .24, .22) * (.6 + .6 * step(.5, fract((p.x + p.y) / .7))), .8);
    solid = 1.; hard = c; rough = 1.; metal = 0.;
  }
  float facing = pow(1. - clamp(-d.z, 0., 1.), 5.); inside *= (1. - solid) * (1. - facing) * mix(vec3(1.), normalize(uGlass) * 1.732, .45 * (1. - .85 * smoothstep(0., .5, uNight))) * (1. - .4 * uGlass);
  diffuseColor.rgb = mix(mirror, hard, solid);`

const LEAF_VERTEX = /* glsl */`
attribute vec4 iPlace, iKind; uniform float uClock, uTime, uBulk; varying vec2 vLeaf; varying float vTint, vShade;
vec3 placeLeaf() {
  float p = clamp((uClock - iKind.z) / 1.1, 0., 1.), q = p - 1., s = p <= 0. ? 0. : 1. + q * q * (2.4 * q + 1.4), a = iKind.y * 6.283; mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
  vec3 v = position; v.xz = turn * v.xz; vLeaf = uv; vTint = iKind.w + hashLeaf(iKind.y * 91.7) * .18; vShade = .62 + .38 * clamp(v.y * .7 + .5, 0., 1.);
  v *= iPlace.w * s * uBulk; v.y *= iKind.x; v.xz += vec2(sin(uTime * 1.3 + iPlace.x + v.y), cos(uTime * 1.1 + iPlace.z)) * .018 * max(0., v.y); return iPlace.xyz + v;
}`

// ---- small textures and shapes ----
/** Four channels of soft noise that repeats: large spots, grain, streaks and dots. */
function noiseTexture() {
  const n = 128, data = new Uint8Array(n * n * 4), r = seeded(77), layer = cells => { const g = Float32Array.from({ length: cells * cells }, () => r()); return (x, y) => { const u = x * cells / n, v = y * cells / n, i = Math.floor(u), j = Math.floor(v), a = smoothstep(0, 1, u - i), b = smoothstep(0, 1, v - j), at = (p, q) => g[(q % cells) * cells + p % cells]; return lerp(lerp(at(i, j), at(i + 1, j), a), lerp(at(i, j + 1), at(i + 1, j + 1), a), b) } }
  const L = [4, 8, 16, 32, 64, 128].map(layer)
  for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++) { data[k++] = 255 * (L[0](x, y) * .3 + L[1](x, y) * .25 + L[2](x, y) * .2 + L[3](x, y) * .15 + L[4](x, y) * .1); data[k++] = 255 * (L[3](x, y) * .3 + L[4](x, y) * .35 + L[5](x, y) * .35); data[k++] = 255 * (L[2](x, y) * .6 + L[4](x, y) * .4); data[k++] = 255 * L[5](x, y) }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true
  return t
}
/** A spray of leaves: red is the light on them, alpha their outline. */
function leafTexture() {
  const n = 128, data = new Uint8Array(n * n * 4), r = seeded(5)
  for (let i = 0; i < n * n; i++) data.set([120, 120, 120, 0], i * 4)
  for (let k = 0; k < 150; k++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * n * .41, cx = n / 2 + Math.cos(a) * d, cy = n / 2 + Math.sin(a) * d, turn = a + (r() - .5) * 1.8, long = 6 + r() * 5, slim = long * (.34 + r() * .14), c = Math.cos(turn), s = Math.sin(turn), tone = 105 + r() * 120
    for (let y = Math.max(0, Math.floor(cy - long)); y < Math.min(n, cy + long); y++) for (let x = Math.max(0, Math.floor(cx - long)); x < Math.min(n, cx + long); x++) { const u = ((x - cx) * c + (y - cy) * s) / long, v = ((y - cy) * c - (x - cx) * s) / slim; if (Math.abs(v) < 1 - u * u) data.set([tone * (v > 0 ? 1 : .8), tone, tone, 255], (y * n + x) * 4) }
  }
  const t = new THREE.DataTexture(data, n, n); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true
  return t
}
const withInstances = (shape, data, stride, names) => {
  const g = new THREE.InstancedBufferGeometry(); for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a.clone())
  g.setIndex(shape.index.clone()); const buffer = new THREE.InstancedInterleavedBuffer(data, stride); names.forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)))
  g.instanceCount = data.length / stride; return g
}
const shape = (position, normal, uv, index) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); return g }
function bushShape() {
  const r = seeded(31), position = [], normal = [], uv = [], index = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler()
  for (let k = 0; k < 13; k++) {
    const a = k * 2.4, y = 1 - (k + .5) / 13 * 1.7, l = Math.sqrt(Math.max(0, 1 - y * y)), c = [Math.cos(a) * l * .5, y * .5, Math.sin(a) * l * .5], s = .55 + r() * .16; q.setFromEuler(e.set(r() * 6.28, r() * 6.28, r() * 6.28))
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v.set(x * s, z * s, 0).applyQuaternion(q); position.push(c[0] + v.x, c[1] + v.y, c[2] + v.z); v.set(c[0] * 2 + v.x * .5, c[1] * 2 + v.y * .5 + .25, c[2] * 2 + v.z * .5).normalize(); normal.push(v.x, v.y, v.z); uv.push((x + 1) / 2, (z + 1) / 2) }
    const b = k * 4; index.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  return shape(position, normal, uv, index)
}

/** Everything that all towers share: textures, shapes, and the makers of their materials (one program for each kind). */
function createLooks() {
  const box = new THREE.BoxGeometry(2, 2, 2), quad = shape([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], null, [0, 1, 2, 0, 2, 3]), bush = bushShape(); box.deleteAttribute('uv')
  const noise = noiseTexture(), leaves = leafTexture(), common = { uNoise: { value: noise }, uNight: { value: 0 }, uTime: { value: 0 }, uFar: { value: NEAR.medium }, uFancy: { value: 1 } }
  const patch = (material, key, uniforms, edit) => { material.onBeforeCompile = shader => { Object.assign(shader.uniforms, uniforms); edit(shader) }; material.customProgramCacheKey = () => `towers-${key}`; return material }
  /** Numbers of one tower. */
  const numbers = () => ({ ...common, uClock: { value: DONE }, uStage: { value: new THREE.Vector4(1e6, 1e6, 0, 1e6) }, uEyeAt: { value: new THREE.Vector3() }, uWork: { value: 0 }, uBulk: { value: 1 }, uBody: { value: new THREE.Vector4(0, 0, 10, 10) }, uFlood: { value: new THREE.Vector4(1e5, 1e5, 1e5, 0) }, uGlass: { value: new THREE.Color(.2, .25, .3) }, uFrame: { value: new THREE.Color(0xbbbbbb) }, uStrip: { value: new THREE.Color(0x222222) }, uFacade: { value: new THREE.Vector4(.9, 1.5, .5, .5) } })
  const frame = u => patch(new THREE.MeshStandardMaterial(), 'frame', u, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PLACE}\n${FRAME_LINKS}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turnBy(iTurn, normal);').replace('#include <begin_vertex>', FRAME_BODY).replace('#include <project_vertex>', NUDGE)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHARED}\nuniform vec4 uBody, uFlood; uniform float uWork; uniform mat3 normalMatrix; ${FRAME_LINKS}\nvec3 turnBy(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <map_fragment>', FRAME_COLOUR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', FRAME_EDGE).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = glowing;')
  })
  const glass = u => patch(new THREE.MeshStandardMaterial(), 'glass', u, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PANE_VERTEX}`).replace('#include <beginnormal_vertex>', 'vec3 placed = placePane(position.xy), objectNormal = paneNormal;').replace('#include <begin_vertex>', 'vec3 transformed = placed;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${SHARED}\nuniform vec3 uGlass, uFrame, uStrip; uniform vec4 uFacade; uniform float uFancy; varying vec2 vAt; varying vec3 vRay, vSpot; flat varying vec4 vPane, vRoom; flat varying vec3 vSide, vRise;`)
      .replace('#include <map_fragment>', PANE_COLOUR).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(1., metal, solid);')
      // No pane hangs quite straight, and none is quite flat: that is what makes reflections in a facade look real.
      .replace('#include <normal_fragment_maps>', `{ float loose = (1. - solid) * mix(1., .22, calm); vec4 wavy = texture2D(uNoise, vSpot.xy * .012 + vSpot.zz * .009);
        normal = normalize(normal + vSide * ((hash(seed * 2.1) - .5) * .034 + (wavy.r - .5) * .03) * loose + vRise * ((hash(seed * 8.3) - .5) * .024 + (wavy.b - .5) * .02) * loose); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = inside;')
  })
  const plants = u => patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .4, alphaToCoverage: true }), 'plants', { ...u, uLeaves: { value: leaves } }, s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nfloat hashLeaf(float n) { return fract(sin(n) * 43758.5453); }\n${LEAF_VERTEX}`).replace('#include <begin_vertex>', 'vec3 transformed = placeLeaf();')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaves; uniform float uNight; varying vec2 vLeaf; varying float vTint, vShade;')
      .replace('#include <map_fragment>', `vec4 leaf = texture2D(uLeaves, vLeaf); vec2 texel = fwidth(vLeaf) * 128.; vec3 green = mix(vec3(.070, .135, .030), vec3(.150, .205, .045), vTint * 2.);
        if (vTint > .75) green = mix(vec3(.50, .12, .20), vec3(.70, .55, .60), fract(vTint * 13.)); diffuseColor = vec4(green * (.35 + 1.1 * leaf.r) * vShade, leaf.a * (1. + .25 * clamp(log2(max(texel.x, texel.y)), 0., 5.)));`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vec3(1., .72, .42) * uNight * .22;')
  })
  const shade = u => patch(new THREE.MeshDepthMaterial(), 'shade', u, s => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PLACE}`).replace('#include <begin_vertex>', 'vec3 transformed = placeBox(position, true);') })
  return { box, quad, bush, common, numbers, frame, glass, plants, shade, dispose() { for (const item of [box, quad, bush, noise, leaves]) item.dispose() } }
}

/** Names of the towers and the helipad marking, painted once into one picture. */
function createSigns() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 9; g.beginPath(); g.arc(128, 896, 112, 0, 7); g.stroke(); g.lineWidth = 4; g.beginPath(); g.arc(128, 896, 98, 0, 7); g.stroke(); g.fillRect(84, 838, 22, 116); g.fillRect(150, 838, 22, 116); g.fillRect(100, 886, 56, 20)
  const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0, transparent: true, depthWrite: false, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  return {
    material,
    write(row, name) { g.clearRect(0, row * 1024 / ROWS, 1024, 1024 / ROWS); g.font = '600 84px "Segoe UI", "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '6px'; g.fillText(name.toUpperCase(), 512, (row + .52) * 1024 / ROWS, 990); texture.needsUpdate = true },
    geometry(signs, row) {
      const position = [], normal = [], uv = [], index = []
      for (const s of signs) {
        const c = Math.cos(s.yaw || 0), n = Math.sin(s.yaw || 0), b = position.length / 3, [u0, v0, u1, v1] = s.kind === 'pad' ? [0, 0, .25, .25] : [0, 1 - (row + 1) / ROWS, 1, 1 - row / ROWS]
        for (const [x, y] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { if (s.flat) { position.push(s.x + x * s.wide, s.y, s.z - y * s.high); normal.push(0, 1, 0) } else { position.push(s.x + x * s.wide * c, s.y + y * s.high, s.z - x * s.wide * n); normal.push(n, 0, c) } uv.push(x < 0 ? u0 : u1, y < 0 ? v0 : v1) }
        index.push(b, b + 1, b + 2, b, b + 2, b + 3)
      }
      return shape(position, normal, uv, index)
    },
    dispose() { texture.dispose(); material.dispose() },
  }
}

/** The slewing part of a tower crane with trolley, cable and a load that swings. Its jib points along +x. */
function createCrane(looks) {
  const yellow = 0xf0b323, parts = { top: [], jib: [], load: [], cable: [] }, V = [0, 0, 0, 1]
  const box = (list, x, y, z, sx, sy, sz, colour = yellow, stuff = 1, q = V) => list.push(x, y, z, 0, sx / 2, sy / 2, sz / 2, 1, ...q, 0, 1e9, colour, stuff)
  const bar = (list, a, b, w, colour) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); box(list, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, w, l, w, colour, 1, q.toArray()) }
  const { top, jib, load, cable } = parts, L = 31, step = 1.9
  box(top, 0, .2, 0, 2.1, .5, 2.1); box(top, 0, .7, 0, 1.6, .6, 1.6, 0x3a3f42)
  for (const s of [-1, 1]) { bar(top, [.7, .8, s * .7], [0, 7.6, s * .12], .16); bar(top, [-.7, .8, s * .7], [0, 7.6, s * .12], .16); bar(top, [-.6, 1.2, s * .6], [-11.5, 1.2, s * .6], .18) }
  for (let x = -11; x < -1; x += 1.6) bar(top, [x, 1.2, -.6], [x + 1.6, 1.2, .6], .08)
  for (let i = 0; i < 4; i++) box(top, -10.9 + i * .75, .5, 0, .6, 2.1, 1.5, i % 2 ? 0x9a9891 : 0x86847e, 0); box(top, -7.2, 1.9, 0, 1.8, 1.1, 1, 0x3a3f42); bar(top, [0, 7.5, 0], [-10.6, 1.4, 0], .07, 0x555a5d)
  box(top, 1.5, .1, 1.5, 1.5, 1.9, 1.3, 0xe9e7e1); box(top, 2.1, .35, 1.5, .5, 1.2, 1.1, 0x1b2a33, 2)
  for (const s of [-1, 1]) bar(jib, [.8, 1, s * .55], [L, 1, s * .4], .13); bar(jib, [.8, 2.4, 0], [L - .6, 1.9, 0], .15)
  for (let x = .9, k = 0; x < L - 1; x += step, k++) for (const s of [-1, 1]) { const u = k % 2 ? x + step : x, v = k % 2 ? x : x + step, hi = q => lerp(2.4, 1.9, q / L); bar(jib, [u, 1, s * .5], [v, hi(v), 0], .07); if (s > 0) bar(jib, [x, 1, -.5], [x + step, 1, .5], .06) }
  box(jib, L, 1.3, 0, .5, .7, 1, 0xd6402c)
  box(cable, 0, -.5, 0, .05, 1, .05, 0x2a2c2e)
  box(top, 0, 7.8, 0, .35, .35, .35, 0xff2a1a, 12); box(load, 0, 0, 0, .5, .8, .4, 0xd6402c); for (const s of [-1, 1]) for (const t of [-1, 1]) bar(load, [0, -.3, 0], [s * 1.6, -2.4, t * .5], .04, 0x2a2c2e)
  for (let i = 0; i < 4; i++) box(load, 0, -3.5, (i - 1.5) * .32, 3.6, 2.2, .14, i % 2 ? 0x6f8896 : 0x8ba3ae, 2); box(load, 0, -4.7, 0, 3.9, .16, 1.6, 0x8a5f3a, 6)
  const group = new THREE.Group(), head = new THREE.Group(), material = looks.frame(looks.numbers()), made = {}
  for (const name in parts) { const g = withInstances(looks.box, new Float32Array(parts[name]), BOX_STRIDE, ['iPlace', 'iSize', 'iTurn', 'iKind']), m = new THREE.Mesh(g, material); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 40); m.castShadow = false; made[name] = m }
  head.add(made.top, made.jib); group.add(head, made.cable, made.load); group.name = 'crane'
  const hook = { x: 0, z: 0, vx: 0, vz: 0, new: true }; let time = 0, angle = 0
  return {
    group,
    /** stage: see stages(). seed shifts the work so that two cranes never move alike. */
    update(dt, d, stage, seed) {
      time += dt; group.visible = stage.mast > .5; if (!group.visible) return
      // One round: lift, swing over, set down, swing back empty.
      const round = 7.5, n = Math.floor(time / round), u = time / round - n, r = seeded(n * 31 + seed), pickUp = 2.3 + (seed % 5) * .2, drop = Math.PI + (r() - .5) * 1.5, reach = lerp(d.mast.x - 6, d.mast.x + 5, r()), over = smoothstep(.22, .5, u) - smoothstep(.76, .99, u)
      angle = lerp(pickUp, drop, over); head.position.set(d.mast.x, stage.mast, d.mast.z); head.rotation.y = angle
      made.jib.rotation.z = stage.fold * 1.28; made.jib.scale.x = 1 - stage.fold * .55; made.top.scale.x = 1 - stage.fold * .35
      const out = lerp(24, reach, over), x = d.mast.x + Math.cos(angle) * out, z = d.mast.z - Math.sin(angle) * out, y = stage.mast + .9
      const low = Math.min(Math.max(3, y - 7), 30), long = lerp(low, 5, smoothstep(0, .2, u)) + smoothstep(.5, .6, u) * smoothstep(.76, .68, u) * 5 + smoothstep(.8, .99, u) * (low - 5)
      if (hook.new) { hook.new = false; hook.x = x; hook.z = z }
      // The load is a pendulum under the trolley.
      for (let k = 0, h = Math.min(dt, .1) / 3; k < 3; k++) { const pull = 9.8 / (long * .55 + 3); hook.vx += ((x - hook.x) * pull - hook.vx * .35) * h; hook.vz += ((z - hook.z) * pull - hook.vz * .35) * h; hook.x += hook.vx * h; hook.z += hook.vz * h }
      const dx = clamp(hook.x - x, -long * .45, long * .45), dz = clamp(hook.z - z, -long * .45, long * .45), work = stage.fold < .05
      made.cable.visible = made.load.visible = work; made.cable.position.set(x, y, z); made.cable.scale.set(1, Math.hypot(long, dx, dz), 1); made.cable.rotation.set(-Math.atan2(dz, long), 0, Math.atan2(dx, long))
      made.load.position.set(x + dx, y - long, z + dz); made.load.rotation.y = angle * .6 + time * .12; made.load.geometry.instanceCount = u > .68 && u < .98 ? 1 : Infinity
    },
    dispose() { for (const m of Object.values(made)) m.geometry.dispose(); material.dispose(); group.removeFromParent() },
  }
}

/** Welding sparks at the edge of the topmost floors, dust on the ground and round every new floor, all in one draw call. */
function createFlurry(looks) {
  const SPARKS = 150, DUST = 70, n = SPARKS + DUST, seeds = new Float32Array(n * 4), r = seeded(9); for (let i = 0; i < n; i++) seeds.set([i < SPARKS ? i % 5 : 9, r(), r(), r()], i * 4)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4))
  const uniforms = { uTime: looks.common.uTime, uNight: looks.common.uNight, uScale: { value: 700 }, uSlab: { value: 0 }, uSpread: { value: new THREE.Vector4() }, uForce: { value: new THREE.Vector3() } }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`
      attribute vec4 aSeed; uniform float uTime, uNight, uScale, uSlab; uniform vec4 uSpread; uniform vec3 uForce; varying vec4 vTone; varying float vCore;
      float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
      void main() {
        vec3 p; float size; vCore = 0.;
        if (aSeed.x < 8.) { // Five welders; each works for a moment, then somewhere else.
          float beat = uTime / (1.1 + aSeed.x * .23) + aSeed.x * 3.7, turn = floor(beat), a = h(turn + aSeed.x * 17.) * 4., s = fract(a) * 2. - 1., on = step(fract(beat), .72) * step(.25, h(turn * 3.1 + aSeed.x)) * uForce.x;
          vec2 side = a < 1. ? vec2(s, 1.) : a < 2. ? vec2(1., s) : a < 3. ? vec2(s, -1.) : vec2(-1., s); vec3 at = vec3(uSpread.x + side.x * uSpread.z, uSlab - 4. * floor(h(turn * 7.7 + aSeed.x) * 3.) + .6, uSpread.y + side.y * uSpread.w);
          float life = fract(uTime * (1.1 + aSeed.y * .6) + aSeed.z), t = life * 1.5; vec3 v = vec3((aSeed.y - .5) * 5. + side.x * 2., 1.5 + aSeed.w * 3.5, (aSeed.z - .5) * 5. + side.y * 2.);
          bool flare = aSeed.w > .955; p = at + (flare ? vec3(0.) : v * t - vec3(0., 4.9 * t * t, 0.)); size = flare ? 2.6 + 1.6 * h(floor(uTime * 24.) + aSeed.x) : .16; vCore = flare ? 1. : 0.;
          vTone = vec4((flare ? vec3(.65, .82, 1.) * (.5 + .7 * h(floor(uTime * 30.) + aSeed.x * 3.)) : mix(vec3(1., .82, .45), vec3(1., .32, .06), life) * (1. - life) * 2.4) * on * mix(.8, 1.3, uNight), 0.);
        } else {
          vCore = -1.; float life = fract(uTime * .17 + aSeed.y), a = aSeed.z * 6.283, low = step(aSeed.w, uForce.z); vec2 o = vec2(cos(a), sin(a)); float far = (.9 + life * .35);
          p = vec3(uSpread.x + o.x * uSpread.z * 1.2 * far, low > .5 ? .6 + life * 4. : uSlab + 1. - life * 5., uSpread.y + o.y * uSpread.w * 1.2 * far); size = (low > .5 ? 5. : 2.4) + life * 6.;
          vTone = vec4(vec3(.50, .43, .34) * (1. - uNight * .85), .30 * uForce.y * smoothstep(0., .2, life) * (1. - life) * (1. - uNight * .5));
        }
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(size * uScale / max(.1, -m.z), aSeed.x < 8. ? 1.5 : 0., 220.); if ((vCore < 0. ? vTone.a : dot(vTone.rgb, vec3(1.))) < .004) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`varying vec4 vTone; varying float vCore; void main() { bool dust = vCore < -.5; float d = length(gl_PointCoord - .5) * 2.; float a = vCore > .5 ? pow(max(0., 1. - d), 3.) * .7 + smoothstep(.16, .02, d) * 2. : smoothstep(1., .1, d); gl_FragColor = vec4(vTone.rgb * (dust ? 1. : a), 1.);
      #include <colorspace_fragment>
      gl_FragColor = dust ? gl_FragColor * vTone.a * a : vec4(gl_FragColor.rgb, 0.); // Dust covers what is behind it, sparks only add light.
    }`,
  })
  const points = new THREE.Points(g, material); points.frustumCulled = false; points.renderOrder = 5
  return { points, uniforms, dispose() { g.dispose(); material.dispose(); points.removeFromParent() } }
}

/** Lamps and red warning lights of all towers in one draw call. */
function createLamps(looks, plots) {
  const MAX = 420, g = new THREE.BufferGeometry(), sets = { position: 3, tone: 3, look: 4 }, size = new THREE.Vector2(1280, 720)
  for (const name in sets) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX * sets[name]), sets[name]))
  const uniforms = { uTime: looks.common.uTime, uNight: looks.common.uNight, uScale: { value: 700 }, uLit: { value: new Array(plots.length).fill(1e6) } }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec3 tone; attribute vec4 look; uniform float uTime, uNight, uScale, uLit[${plots.length}]; varying vec3 vTone;
      void main() {
        int slot = int(mod(look.w, 8.) + .5); float tall = floor(look.w / 8.); vec4 m = modelViewMatrix * vec4(position, 1.); float d = max(.1, -m.z), px = look.x * uScale / d;
        float on = mix(uNight, 1., look.z) * step(tall, uLit[slot]); if (look.y > .5) on *= .05 + .95 * smoothstep(.62, .5, abs(fract(uTime * .42 + float(slot) * .37) - .5) * 2.);
        // Warning lights stay visible from the other side of the map.
        vTone = tone * on * clamp(sqrt(px / 3.2), look.y > .5 ? .55 : .3, 1.) * smoothstep(look.y > .5 ? 6500. : 2600., 1200., d);
        m.xyz *= 1. - min(.6, d * .1) / d; gl_Position = projectionMatrix * m; gl_PointSize = clamp(px, 3.2, 260.); if (dot(vTone, vec3(1.)) < .004) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`varying vec3 vTone; void main() { float d = length(gl_PointCoord - .5) * 2., a = pow(max(0., 1. - d), 2.6) * .5 + smoothstep(.2, .04, d) * .9; gl_FragColor = vec4(vTone * a, 1.);
      #include <colorspace_fragment>
    }`,
  })
  const points = new THREE.Points(g, material); points.frustumCulled = false; points.renderOrder = 4; points.onBeforeRender = renderer => renderer.getDrawingBufferSize(size)
  return {
    points, uniforms, size,
    fill(list) { const { position, tone, look } = g.attributes, c = new THREE.Color(); let n = 0; for (const { slot, x, y, z, up, lamp } of list) { if (n === MAX) break; c.set(lamp.colour); position.setXYZ(n, x, y, z); tone.setXYZ(n, c.r, c.g, c.b); look.setXYZW(n, lamp.size, lamp.blink, lamp.day, slot + 8 * Math.floor(Math.max(0, up))); n++ } g.setDrawRange(0, n); position.needsUpdate = tone.needsUpdate = look.needsUpdate = true; points.visible = n > 0 },
    dispose() { g.dispose(); material.dispose(); points.removeFromParent() },
  }
}

/** See the plots in grammar.js. time: seconds a tower takes to grow. event('start' | 'floor' | 'top' | 'done', { id, x, y, z, floor }) is optional.
 *  Also returns surfaceAt (for extendGround): the paving in front of finished towers. */
export function createTowers({ scene, map, colliders, quality = 'medium', time = BUILD_TIME, sound = () => {}, event = () => {} }) {
  const looks = createLooks(), signs = typeof document === 'undefined' ? null : createSigns(), root = new THREE.Group(), eye = new THREE.Vector3(), inverse = new THREE.Matrix4(); root.name = 'towers'; scene.add(root)
  const plots = PLOTS.map(p => ({ ...p, y: levelOf(map, p), built: null, progress: 0 })), sites = new Map(), lamps = createLamps(looks, plots); root.add(lamps.points); lamps.points.visible = false
  let elapsed = 0, near = NEAR[quality] || NEAR.medium, fancy = quality !== 'low', warm = 3
  looks.common.uFar.value = near; looks.common.uFancy.value = fancy ? 1 : 0

  // One tiny tower below the ground, drawn for the first frames, so that the programs are ready before the first order.
  const proof = new THREE.Group(), spare = looks.numbers(), proofs = []
  { const mesh = (shape, data, stride, names, material) => { const g = withInstances(shape, new Float32Array(data), stride, names), m = new THREE.Mesh(g, material); m.frustumCulled = false; m.receiveShadow = true; proof.add(m); proofs.push(g, material); return m }
    spare.uClock = { value: -1 }; const f = mesh(looks.box, new Array(BOX_STRIDE).fill(0), BOX_STRIDE, ['iPlace', 'iSize', 'iTurn', 'iKind'], looks.frame(spare)); f.castShadow = true; f.customDepthMaterial = looks.shade(spare); proofs.push(f.customDepthMaterial)
    mesh(looks.quad, new Array(PANE_STRIDE).fill(0), PANE_STRIDE, ['iA', 'iB', 'iC', 'iD', 'iRoom'], looks.glass(spare)); mesh(looks.bush, new Array(PLANT_STRIDE).fill(0), PLANT_STRIDE, ['iPlace', 'iKind'], looks.plants(spare)); root.add(proof) }

  const toWorld = (p, x, z) => { const c = Math.cos(p.heading), s = Math.sin(p.heading); return { x: p.x + x * c - z * s, z: p.z + x * s + z * c } }
  const byId = id => plots.find(p => p.id === id)
  const preview = (id, seed, style) => { const p = byId(id); return p ? tellBox(design(p, { seed: seed ?? 1, style })) : null }

  function order(id, { seed = 1 + Math.floor(Math.random() * 1e6), style } = {}) {
    const plot = byId(id); if (!plot || plot.built) return null
    const d = design(plot, { seed, style }), u = looks.numbers(), row = plots.indexOf(plot), group = new THREE.Group(), { palette } = d; group.name = `tower-${id}`
    group.position.set(plot.x, plot.y, plot.z); group.rotation.y = -plot.heading; group.updateMatrixWorld()
    u.uGlass.value.setRGB(...palette.glass); u.uFrame.value.set(palette.frame); u.uStrip.value.set(palette.strip); u.uFacade.value.set(palette.high, palette.step, palette.warm, palette.lit); u.uBody.value.set(0, d.back, d.half.x * .95, -d.lobby.front - d.back < d.half.z ? -d.lobby.front : d.half.z)
    if (d.style === 'deco') { const [a, b] = d.solids.slice(1); u.uFlood.value.set(a.y0, b.y0, d.top, 1) } else if (d.style === 'twist' || d.style === 'twin') u.uFlood.value.set(d.top, 1e5, 1e5, .8)
    const mesh = (shape, data, stride, names, material, name) => { const g = withInstances(shape, data, stride, names), m = new THREE.Mesh(g, material); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, d.peak / 2, 0), Math.hypot(d.peak / 2, 22)); m.matrixAutoUpdate = false; m.receiveShadow = true; m.name = name; group.add(m); return m }
    const frame = mesh(looks.box, d.boxes, BOX_STRIDE, ['iPlace', 'iSize', 'iTurn', 'iKind'], looks.frame(u), 'frame'), glass = mesh(looks.quad, d.panes, PANE_STRIDE, ['iA', 'iB', 'iC', 'iD', 'iRoom'], looks.glass(u), 'glass'), plants = mesh(looks.bush, d.plants, PLANT_STRIDE, ['iPlace', 'iKind'], looks.plants(u), 'plants')
    const site = { plot, d, u, group, frame, glass, plants, clock: 0, stage: stages(d, 0), shapes: [], floor: -1, growing: true, seed: d.seed + row * 7, toppedOut: false }
    // The shadow needs only the plain body of a finished tower, but all parts of a growing one.
    frame.castShadow = true; frame.customDepthMaterial = looks.shade(u)
    frame.onBeforeShadow = () => { site.shown = frame.geometry.instanceCount; frame.geometry.instanceCount = site.growing ? d.count.all : d.count.hull }; frame.onAfterShadow = () => { frame.geometry.instanceCount = site.shown }
    if (signs) { signs.write(row, d.name); const m = new THREE.Mesh(signs.geometry(d.signs, row), signs.material); m.matrixAutoUpdate = false; m.renderOrder = 2; m.visible = false; group.add(m); site.sign = m }
    site.crane = createCrane(looks); site.flurry = createFlurry(looks); group.add(site.crane.group, site.flurry.points)
    addShapes(site); root.add(group); sites.set(id, site)
    plot.built = { seed: d.seed, style: d.style, floors: d.floors }; plot.progress = 0; place(site); relight()
    event('start', { id, x: plot.x, y: plot.y, z: plot.z, floor: 0 }); sound('engineStart', { x: plot.x, y: plot.y, z: plot.z, volume: .5, rate: .6 })
    return tellBox(d)
  }
  /** Solid bodies. They grow with the tower. Up to the lobby they count as a building, above it as a tower, so that what flies between houses can tell. */
  function addShapes(site) {
    const { plot, d } = site, lobby = PLINTH + d.lobby.high, box = (s, y0, y1, tag, extra = {}) => { const at = toWorld(plot, s.x, s.z + d.back), shape = colliders.addBox({ x: at.x, z: at.z, hx: s.hx, hz: s.hz, heading: plot.heading - s.yaw, minY: plot.y + (y0 || -3), maxY: plot.y + y1, tag, ...extra }); shape.full = y1; shape.foot = y0; site.shapes.push(shape); return shape }
    for (const s of d.solids) { if (!s.y0) { box({ ...s, hx: Math.min(s.hx, d.half.x), hz: Math.min(s.hz, d.half.z) }, 0, lobby, 'building'); if (s.y1 > lobby + 1) box(s, lobby, s.y1, 'tower') } else box(s, s.y0, s.y1, 'tower', { landable: !!s.landable }) }
    site.fence = colliders.addBox({ x: plot.x, z: plot.z, hx: plot.hx, hz: plot.hz, heading: plot.heading, minY: plot.y - 3, maxY: plot.y + 2.4, tag: 'hoarding' })
  }
  function openUp(site) { // The hoarding goes, the paving stays.
    if (!site.fence) return
    const { plot } = site; colliders.remove(site.fence); site.fence = null
    site.plinth = colliders.addBox({ x: plot.x, z: plot.z, hx: plot.hx - .15, hz: plot.hz - .15, heading: plot.heading, minY: plot.y - 3, maxY: plot.y + PLINTH, tag: 'plinth', landable: true }); site.plinth.step = true
  }
  /** Sets everything to the site's clock. */
  function place(site) {
    const { plot, d, u, stage } = site, t = site.clock; stages(d, t, stage)
    u.uClock.value = site.growing ? t : DONE; if (site.growing) u.uStage.value.set(stage.core, stage.skin, stage.mast, stage.lit); else u.uStage.value.set(1e6, 1e6, 0, 1e6)
    u.uWork.value = site.growing ? clamp((t - 2) / 2, 0, 1) * clamp((38 - t) / 3, 0, 1) : 0; lamps.uniforms.uLit.value[plots.indexOf(plot)] = site.growing ? Math.max(-1, stage.lit) : 1e6
    for (const s of site.shapes) { const top = site.growing ? Math.min(s.full, s.landable ? (t > 34 ? s.full : 0) : stage.core) : s.full; s.maxY = plot.y + Math.max(top, s.foot || -3) }
    if (site.sign) site.sign.visible = t > 37.6
    plot.progress = site.growing ? Math.min(.999, t / BUILD_TIME) : 1
  }
  function complete(site) {
    site.clock = BUILD_TIME; site.growing = false; place(site); openUp(site); site.crane?.dispose(); site.flurry?.dispose(); site.crane = site.flurry = null
  }
  function finish(id) { const site = sites.get(id); if (site?.growing) complete(site) }
  function tearDown(id) {
    const site = sites.get(id); if (!site) return false
    site.crane?.dispose(); site.flurry?.dispose(); for (const m of [site.frame, site.glass, site.plants]) { m.geometry.dispose(); m.material.dispose() } site.frame.customDepthMaterial.dispose(); site.sign?.geometry.dispose(); site.group.removeFromParent()
    for (const s of [...site.shapes, site.fence, site.plinth]) if (s) colliders.remove(s)
    sites.delete(id); site.plot.built = null; site.plot.progress = 0; relight(); return true
  }
  function relight() {
    const list = []
    for (const { plot, d } of sites.values()) for (const lamp of d.lamps) { const at = toWorld(plot, lamp.x, lamp.z); list.push({ slot: plots.indexOf(plot), x: at.x, y: plot.y + lamp.y, z: at.z, up: lamp.y, lamp }) }
    lamps.fill(list)
  }

  function work(site, dt) {
    const { plot, d, stage } = site, before = site.clock; site.clock += dt * BUILD_TIME / time
    if (site.clock >= BUILD_TIME) { complete(site); event('done', { id: plot.id, x: plot.x, y: plot.y + d.top, z: plot.z, floor: d.floors }); sound('cheer', { x: plot.x, y: plot.y, z: plot.z, volume: .7, rate: 1 }); return }
    place(site); site.crane.update(dt, d, stage, site.seed)
    const t = site.clock, f = site.flurry.uniforms, floor = d.steps.findLastIndex(s => s[0] <= t); f.uSlab.value = stage.slab; f.uSpread.value.set(0, d.back, d.half.x, d.half.z); f.uForce.value.set(stage.working ? 1 : 0, clamp(t / 1, 0, 1) * clamp((36 - t) / 3, 0, 1), t < 5 ? 1 : .35)
    const at = (volume, rate, up = stage.slab) => ({ x: plot.x, y: plot.y + up, z: plot.z, volume, rate })
    if (floor > site.floor) { site.floor = floor; sound('thump', at(.5, .62 + .1 * (floor % 3))); event('floor', { id: plot.id, x: plot.x, y: plot.y + stage.slab, z: plot.z, floor }) }
    else if (stage.working && Math.floor(t * 1.4) !== Math.floor(before * 1.4)) sound('scrape', at(.12, 1.5)) // Welding.
    if (!site.toppedOut && t > 35) { site.toppedOut = true; sound('lift', at(.5, .7, d.top)); event('top', { id: plot.id, x: plot.x, y: plot.y + d.top, z: plot.z, floor: d.floors }) }
  }
  function update(dt, focus, camera) {
    elapsed += dt; looks.common.uTime.value = elapsed % 3600; if (warm && --warm === 0) proof.visible = false
    camera.getWorldPosition(eye)
    if (camera.isPerspectiveCamera) lamps.uniforms.uScale.value = lamps.size.y / (2 * Math.tan(camera.fov * Math.PI / 360))
    for (const site of sites.values()) {
      if (site.growing) work(site, dt)
      const { group, u, d, frame, plants } = site, close = Math.hypot(eye.x - group.position.x, Math.max(0, eye.y - group.position.y - d.top), eye.z - group.position.z) < near
      u.uEyeAt.value.copy(eye).applyMatrix4(inverse.copy(group.matrixWorld).invert())
      frame.geometry.instanceCount = site.growing ? d.count.all : close ? d.count.minor : d.count.outer
      // From far away half of the bushes do, each a little bigger.
      const all = d.plants.length / PLANT_STRIDE; plants.geometry.instanceCount = close ? all : Math.ceil(all * .5); u.uBulk.value = close ? 1 : 1.3
      if (site.flurry) site.flurry.uniforms.uScale.value = lamps.uniforms.uScale.value
      if (site.sign && !site.growing) site.sign.visible = close
    }
  }
  const spot = { y: 0, surface: 'paving' }
  /** Height of the paving and its steps under a point, or null. */
  function surfaceAt(x, z) {
    for (const { plot, fence } of sites.values()) {
      const dx = x - plot.x, dz = z - plot.z; if (fence || Math.abs(dx) > 22 || Math.abs(dz) > 22) continue
      const c = Math.cos(plot.heading), s = Math.sin(plot.heading), lx = dx * c + dz * s, lz = -dx * s + dz * c; if (Math.abs(lx) > plot.hx - .15 || Math.abs(lz) > plot.hz - .15) continue
      const k = (lz + plot.hz - .28) / .36; if (k < 0) return null
      spot.y = plot.y + PLINTH * (k < 3 ? (Math.floor(k) + .7) / 3.4 : 1); return spot
    }
    return null
  }
  return {
    plots, order, preview, finish, tearDown, update, surfaceAt,
    save: () => ({ v: 1, towers: [...sites.values()].map(({ plot, d }) => [plot.id, d.seed, d.style]) }),
    load(data) { for (const id of [...sites.keys()]) tearDown(id); for (const item of Array.isArray(data?.towers) ? data.towers : []) if (Array.isArray(item) && byId(item[0]) && Number.isFinite(item[1])) { order(item[0], { seed: item[1], style: item[2] }); finish(item[0]) } },
    setNight(n) { looks.common.uNight.value = clamp(n, 0, 1); if (signs) signs.material.emissiveIntensity = clamp(n, 0, 1) * 1.7 },
    setQuality(q) { near = NEAR[q] || NEAR.medium; looks.common.uFar.value = near; looks.common.uFancy.value = q === 'low' ? 0 : 1 },
    destroy() { for (const id of [...sites.keys()]) tearDown(id); lamps.dispose(); proofs.forEach(item => item.dispose()); signs?.dispose(); looks.dispose(); root.removeFromParent() },
    get stats() {
      const out = { built: sites.size, growing: 0, calls: sites.size ? 1 : 0, triangles: 0 }
      for (const { growing, frame, glass, plants, group } of sites.values()) { out.growing += growing; out.calls += group.children.filter(m => m.isMesh && m.visible).length; for (const m of [frame, glass, plants]) out.triangles += m.geometry.instanceCount * m.geometry.index.count / 3 }
      return out
    },
  }
}
/** The building starts at the highest ground under its front half; the raised beds behind hide what rises further back. */
function levelOf(map, { x, z, hx, hz, heading }) {
  const c = Math.cos(heading), s = Math.sin(heading); let y = -1e9
  for (let i = -4; i <= 4; i++) for (let k = -4; k <= 2; k++) { const lx = i / 4 * hx, lz = k / 4 * hz; y = Math.max(y, map.heightAt(x + lx * c - lz * s, z + lx * s + lz * c)) }
  return y
}
