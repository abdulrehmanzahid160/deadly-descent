// Uniforms and shader pieces used by every scenery material.
import * as THREE from 'three'
import { LAKE, SEA } from '../core/mapData.js'
import { WET } from '../wet.js'

export const CAPTURE_LAYER = 7 // Objects on this layer appear in the captured surroundings.

/** Aerial haze. The sky uses the same colour at its horizon, so distant land melts into it. */
export const HAZE = /* glsl */`
uniform vec3 uEye, uSunDir, uHaze, uHazeSun;
uniform float uTime, uHazeDensity, uNight, uSunLow, uWet;
vec3 hazeColour(vec3 dir) {
  float toSun = max(dot(normalize(dir.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.);
  return mix(uHaze, uHazeSun, uSunLow * pow(toSun, 4.) + (1. - uSunLow) * .35 * toSun * toSun);
}
vec3 applyHaze(vec3 colour, vec3 ray) {
  float d = length(ray), low = mix(1.12, .62, smoothstep(30., 460., cameraPosition.y + ray.y * .6));
  return mix(colour, hazeColour(ray / d), 1. - exp(-pow(d * uHazeDensity * low, 1.6)));
}`
export const NOISE = /* glsl */`
uniform sampler2D uNoise, uDetail, uRelief;
float dither(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 toWorld(vec3 n) { return normalize((vec4(n, 0.) * viewMatrix).xyz); }
vec3 toView(vec3 n) { return normalize((viewMatrix * vec4(n, 0.)).xyz); }
/** Slopes (dh/dx, dh/dz) of rock in rg and of stones in ba, -1..1. */
vec4 slopesAt(vec2 uv) { return texture2D(uRelief, uv) * 2. - 1.; }
vec3 tilt(vec3 n, vec2 slope) { return normalize(n - vec3(slope.x, 0., slope.y)); }`

export const GRASS = /* glsl */`
vec3 grassColour(vec4 macro, vec4 mid) {
  vec3 c = mix(vec3(.058, .084, .022), vec3(.122, .138, .042), smoothstep(.2, .8, macro.r * .65 + mid.r * .35));
  return mix(c, vec3(.225, .195, .078), smoothstep(.52, .86, macro.g * .55 + mid.g * .5) * .75);
}
vec4 macroNoise(vec2 p) { return mix(texture2D(uNoise, p / 613.), texture2D(uNoise, vec2(p.x * .8 - p.y * .6, p.x * .6 + p.y * .8) / 1871.), .4); }
vec4 midNoise(vec2 p) { return texture2D(uNoise, p.yx / 57. + .37); }
float rangeLift(vec2 p) { return smoothstep(2060., 3500., max(abs(p.x), abs(p.y))) * 330.; } // As in placement.js.
float snowLine(vec3 p, vec4 macro, vec4 mid) { return p.y - rangeLift(p.xz) + (mid.r - .5) * 40. + (macro.b - .5) * 34.; }`

/** Ground colours shared by the map terrain and the land beyond it. */
export const GROUND = /* glsl */`
uniform sampler2D uGround;
float groundSand = 0.; // 0..1, set before groundColour is called.
${GRASS}
/** forest: 0..1, or below 0 for mown lawn. edge: metres from the nearest asphalt (or large). Tilts the normal to add surface relief. */
vec3 groundColour(vec3 p, inout vec3 n, float forest, float edge, float dist) {
  vec4 macro = macroNoise(p.xz), mid = midNoise(p.xz);
  vec2 turned = vec2(p.x * .8 - p.z * .6, p.x * .6 + p.z * .8);
  vec4 near1 = texture2D(uDetail, p.xz / 3.7), near2 = texture2D(uDetail, turned / 13.3 + .21);
  float blade = mix(near1.r, near2.r, .45);
  vec4 broad = mix(mid, midNoise(turned * .29), smoothstep(250., 1100., dist) * .85); // From the air the finer pattern would repeat.
  vec3 grass = grassColour(macro, broad) * (.42 + 1.35 * blade);
  float mown = clamp(-forest, 0., 1.);
  float stripe = smoothstep(-.25, .25, sin(p.x * .5236 + .4)) - .5;
  grass = mix(grass, vec3(.076, .108, .030) * (.72 + .62 * near2.r) * (1. + .15 * stripe * (1. - smoothstep(300., 900., dist))), mown * .85);
  // Woodland floor and high pasture use the photograph; two scales hide its repeat.
  vec3 photo = mix(texture2D(uGround, p.xz / 7.3).rgb, texture2D(uGround, p.zx / 23.7 + .4).rgb, .42);
  float litter = mix(near1.a, near2.a, .5);
  vec3 floorColour = mix(photo * vec3(.62, .70, .46), mix(vec3(.082, .060, .034), vec3(.050, .064, .020), smoothstep(.35, .65, mid.g)) * (.5 + 1.2 * litter), .5);
  vec3 canopy = vec3(.026, .043, .019) * (.55 + .9 * near2.g + .5 * mid.b); // What trees too far away to draw look like.
  floorColour = mix(floorColour, canopy, smoothstep(500., 1700., dist) * .85);
  float woods = smoothstep(.12, .6, forest + (mid.b - .5) * .35);
  vec3 c = mix(grass, floorColour, woods);
  vec2 slope = slopesAt(p.xz / 3.7).ba; float relief = mix(.16 * (1. - .6 * mown), .34, woods);
  float pasture = smoothstep(105., 172., p.y - rangeLift(p.xz) + (mid.r - .5) * 46.) * (1. - woods) * (1. - mown);
  c = mix(c, photo * 1.12, pasture * .8);
  // Gravel spills a little way out from the road.
  float stones = smoothstep(3.6, 1.2, edge + (mid.b - .5) * 3.2 + (near1.b - .5) * 1.6);
  stones = mix(stones, smoothstep(.45, .1, edge), smoothstep(.1, .6, mown)); // Lawns are trimmed right up to the paving.
  vec3 gravel = mix(vec3(.155, .14, .115), vec3(.24, .225, .20), near2.b) * (.35 + 1.1 * near1.b);
  c = mix(c, gravel, stones); relief = mix(relief, .5, stones);
  // Bare rock where it is too steep for soil.
  vec2 face = abs(n.x) > abs(n.z) ? p.zy : p.xy;
  float steep = smoothstep(.83, .69, n.y + (mid.g - .5) * .16 + (macro.a - .5) * .1);
  float rock1 = texture2D(uDetail, face / 9.7).g, rock2 = texture2D(uDetail, face.yx / 47. + .13).g;
  float strata = texture2D(uNoise, vec2(p.y / 38. + mid.r * .3, (p.x + p.z) / 900.)).r;
  float broken = texture2D(uDetail, face / 131. + .3).g; // Buttresses and gullies that still read from kilometres away.
  // Far away the small tiles would show as brickwork: long vertical gullies and broad stains take over.
  float remote = smoothstep(250., 1000., dist);
  float gully = texture2D(uNoise, vec2(face.x / 260. + mid.r * .12, face.y / 1500. + .2)).g, stain = texture2D(uNoise, vec2(face.x + face.y * .4, face.y - face.x * .3) / 1130.).r;
  rock1 = mix(rock1, .5, remote * .9); rock2 = mix(rock2, gully, remote); broken = mix(broken, stain * .5 + gully * .5, .4 + .6 * remote);
  vec3 rock = mix(vec3(.060, .058, .056), vec3(.225, .208, .186), smoothstep(.15, .8, rock2 * .5 + strata * .3 + broken * .35)) * (.35 + 1.15 * rock1) * (.55 + .85 * broken);
  c = mix(c, rock, steep);
  // Snow gathers on gentler ground, with a ragged lower edge.
  float snow = smoothstep(181., 198., snowLine(p, macro, mid) + (near2.g - .5) * 14.) * smoothstep(.54, .70, n.y + (near2.g - .5) * .22 + clamp((p.y - 260.) / 2600., 0., .14));
  snow *= 1. - .85 * smoothstep(.60, .74, mid.g * .75 + near2.a * .3) * (1. - smoothstep(215., 290., p.y)); // Wind-bared patches on the pass.
  // On high cliffs it clings to ledges.
  float along = p.x + p.z, ledges = texture2D(uNoise, vec2(along / 52. + mid.r * .3, p.y / 15. + macro.g * 1.4)).g * .55 + texture2D(uNoise, vec2(along / 460., p.y / 52. + .3)).r * .5 + (near2.g - .5) * .24;
  snow = max(snow, steep * smoothstep(224., 262., p.y) * smoothstep(.50, .68, ledges) * .9 * (1. - smoothstep(700., 1500., dist)));
  float ripples = texture2D(uNoise, vec2(turned.x / 9., turned.y / 2.6) + mid.r * .4).g;
  c = mix(c, vec3(.43, .475, .54) * (.66 + .34 * ripples + .20 * near2.g + .26 * macro.r), snow); relief = mix(relief, .20, snow);
  // Fine sand by the sea: blown ripples, footprints of the wind, and a dark wet strip along the water.
  if (groundSand > .01) {
    float sandy = smoothstep(.32, .68, groundSand + (mid.b - .5) * .5 + (near2.b - .5) * .22) * (1. - steep * .8), level = p.y - ${SEA.y.toFixed(1)};
    float ridge = texture2D(uNoise, vec2(turned.x / 1.9, turned.y / 5.5) + mid.r * .5).g, broadSand = texture2D(uNoise, p.xz / 83.).r;
    vec3 sand = mix(vec3(.47, .375, .235), vec3(.60, .505, .345), clamp(broadSand * .9 + ridge * .35 - .1, 0., 1.)) * (.84 + .2 * near1.b + .1 * near2.b);
    float damp = smoothstep(.62, .10, level + (mid.r - .5) * .35);
    c = mix(c, sand * mix(vec3(1.), vec3(.56, .53, .50), damp), sandy); relief = mix(relief, .22 * (1. - damp * .7), sandy);
  }
  // Pebble beach round the lake.
  vec2 fromLake = (p.xz - vec2(${LAKE.x.toFixed(1)}, ${LAKE.z.toFixed(1)})) / vec2(${(LAKE.rx * 1.5).toFixed(1)}, ${(LAKE.rz * 1.5).toFixed(1)});
  if (dot(fromLake, fromLake) < 1.) {
    float level = p.y - ${LAKE.y.toFixed(1)} + (mid.b - .5) * .7;
    float beach = smoothstep(1.5, .75, level), wet = smoothstep(.5, .12, level);
    c = mix(c, gravel * vec3(1.12, 1.06, .96), beach) * (1. - .52 * wet); relief = mix(relief, .5, beach);
  }
  vec2 cliff = (slopesAt(face / 9.7).rg * .55 + slopesAt(face.yx / 47. + .13).gr * .75 + slopesAt(face / 173. + .4).rg * .6) * (1. - .8 * remote) * steep * (1. - snow * .5);
  bool eastWest = abs(n.x) > abs(n.z);
  n = tilt(n, slope * relief * (1. - steep) + slopesAt(turned / 71.).ba * .45 * snow * (1. - remote)); // Drifts.
  n = normalize(n - (eastWest ? vec3(0., cliff.y, cliff.x) : vec3(cliff.x, cliff.y, 0.)));
  return c;
}`

export function createShared(textures) {
  const uniforms = {
    uEye: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uHaze: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() },
    uTime: { value: 0 }, uHazeDensity: { value: 1.36e-4 }, uNight: { value: 0 }, uSunLow: { value: 0 }, ...WET,
    // For the lake: the captured surroundings, sun or moon colour x strength, and the light of the sky.
    uAround: { value: null }, uLight: { value: new THREE.Color() }, uSkyLight: { value: new THREE.Color() },
    uNoise: { value: textures.noise }, uDetail: { value: textures.detail }, uRelief: { value: textures.relief }, uGround: { value: textures.ground },
  }
  /** Adds world position, haze and custom stages to a built-in material. Every stage is optional GLSL. */
  function patch(material, key, { uniforms: own = {}, vertexPars = '', normal, position, pars = '', colour, surface, light = '', roughness, metalness, last = '' } = {}) {
    material.fog = false // Replaced by the haze above.
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms, own)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${HAZE}\nvarying vec3 vAt;\n${vertexPars}`)
        .replace('#include <beginnormal_vertex>', normal || '#include <beginnormal_vertex>')
        .replace('#include <begin_vertex>', `${position || '#include <begin_vertex>'}\nvAt = (modelMatrix * vec4(transformed, 1.)).xyz;`)
      let f = shader.fragmentShader.replace('#include <common>', `#include <common>\n${HAZE}\n${NOISE}\nvarying vec3 vAt;\n${pars}`)
        .replace('#include <opaque_fragment>', 'outgoingLight = applyHaze(outgoingLight, vAt - cameraPosition);\n#include <opaque_fragment>\n' + last)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${light}`)
      if (colour) f = f.replace('#include <color_fragment>', colour)
      if (surface) f = f.replace('#include <normal_fragment_maps>', surface)
      if (roughness) f = f.replace('#include <roughnessmap_fragment>', roughness)
      if (metalness) f = f.replace('#include <metalnessmap_fragment>', metalness)
      shader.fragmentShader = f
    }
    material.customProgramCacheKey = () => `scenery-${key}`
    return material
  }
  return { uniforms, patch }
}

/** The same curve as three's ACESFilmicToneMapping, for matching the plain fog colour of other people's materials to the sky. */
export function toneMapped(colour, exposure) {
  const k = exposure / .6, r = colour.r * k, g = colour.g * k, b = colour.b * k
  const fit = v => (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081)
  const x = fit(.59719 * r + .35458 * g + .04823 * b), y = fit(.076 * r + .90834 * g + .01566 * b), z = fit(.0284 * r + .13383 * g + .83777 * b)
  const c = v => Math.min(1, Math.max(0, v))
  return new THREE.Color(c(1.60475 * x - .53108 * y - .07367 * z), c(-.10208 * x + 1.10813 * y - .00605 * z), c(-.00327 * x - .07276 * y + 1.07602 * z))
}

/** A per-instance buffer that is rewritten while the game runs. */
export function instanceAttribute(size, count) {
  const attribute = new THREE.InstancedBufferAttribute(new Float32Array(size * count), size)
  attribute.setUsage(THREE.DynamicDrawUsage)
  return attribute
}

/** Uploads only the part of a dynamic buffer that is in use. */
export function upload(buffer, items, size = buffer.itemSize) {
  buffer.clearUpdateRanges()
  if (items) { buffer.addUpdateRange(0, items * size); buffer.needsUpdate = true }
}
