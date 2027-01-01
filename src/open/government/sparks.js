// Sparks and smoke that live on the graphics card: a particle is written once when it is born, the shader does the rest.
// Used for fireworks, the coloured smoke of the flypast, and the missiles that are shot down over the country.
import * as THREE from 'three'

const vertexShader = `
  attribute vec4 start, move, look, tint; uniform float uTime, uScale; uniform vec3 uWind; varying vec4 vTint; varying float vAge;
  void main() {
    float t = uTime - start.w, life = move.w, k = max(look.z, .01); vTint = vec4(0.); vAge = 1.; gl_PointSize = 0.; gl_Position = vec4(0., 0., 9., 1.);
    if (t < 0. || t > life) return;
    float far = (1. - exp(-k * t)) / k, u = t / life; vec3 p = start.xyz + move.xyz * far + uWind * t; p.y -= look.w * (t - far) / k;
    vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q;
    float size = 2. * mix(look.x, look.y, sqrt(u)) * uScale / max(.5, -q.z);
    gl_PointSize = clamp(size, 1.5, 900.); vAge = u; vTint = tint;
    vTint.rgb *= min(1., .35 + size * .45); // Small and far sparks fade instead of staying one bright dot.
    if (tint.w > 0.) vTint.rgb *= step(fract(sin(dot(start.xw + move.xy, vec2(12.98, 78.2))) * 43758.5 + t * 9.), mix(1., .45, tint.w)) * mix(1., 1.9, tint.w);
  }`
// A light trail: a line from where the spark is now to where it was a moment ago.
const trailShader = `
  attribute vec4 start, move, look, tint; uniform float uTime; varying vec3 vTint;
  void main() {
    float t = uTime - start.w, life = move.w, k = max(look.z, .01); vTint = vec3(0.); gl_Position = vec4(0., 0., 9., 1.);
    if (t < 0. || t > life) return;
    float s = max(0., t - look.x), far = (1. - exp(-k * s)) / k, u = t / life; vec3 p = start.xyz + move.xyz * far; p.y -= look.w * (s - far) / k;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); vTint = tint.rgb * look.y * pow(1. - u, 1.2);
    if (tint.w > 0.) vTint *= mix(1., step(.4, fract(sin(dot(start.xw + move.xy, vec2(12.98, 78.2))) * 43758.5 + t * 8.)) * 1.7, tint.w);
  }`
const lineShader = `
  varying vec3 vTint;
  void main() {
    gl_FragColor = vec4(vTint, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
const glowShader = `
  varying vec4 vTint; varying float vAge;
  void main() {
    float d = length(gl_PointCoord * 2. - 1.); if (d > 1.) discard;
    float fade = pow(1. - vAge, 1.4); gl_FragColor = vec4(vTint.rgb * fade * (exp(-d * d * 14.) * 1.6 + pow(1. - d, 2.) * .35), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
const smokeShader = `
  uniform float uDay; varying vec4 vTint; varying float vAge;
  void main() {
    vec2 c = gl_PointCoord * 2. - 1.; float d = length(c); if (d > 1.) discard;
    gl_FragColor = vec4(vTint.rgb * mix(.1, 1., uDay) * (1. - .25 * c.y), .5 * smoothstep(0., .02, vAge) * pow(1. - vAge, 1.3) * smoothstep(1., .15, d));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

function layer(max, glow, lines = false) {
  const geometry = new THREE.BufferGeometry(), names = ['start', 'move', 'look', 'tint'], data = {}
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3))
  for (const name of names) { const attribute = new THREE.BufferAttribute(new Float32Array(max * 4), 4); attribute.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, data[name] = attribute) }
  data.start.array.fill(-1e6); geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
  const uniforms = { uTime: { value: 0 }, uScale: { value: 700 }, uDay: { value: 1 }, uWind: { value: new THREE.Vector3(glow ? .4 : 1.6, 0, glow ? .2 : .7) } }
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: lines ? trailShader : vertexShader, fragmentShader: lines ? lineShader : glow ? glowShader : smokeShader, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending })
  const object = lines ? new THREE.LineSegments(geometry, material) : new THREE.Points(geometry, material); object.renderOrder = glow ? 960 : 945; object.visible = false
  let next = 0, from = 0, written = 0, until = 0
  return {
    object, uniforms,
    /** color: [r, g, b], above 1 glows. size and grow are radii in metres. wait: seconds until it is born. twinkle: 0..1. */
    add(x, y, z, vx, vy, vz, { life = 2, size = 1, grow = size, drag = 0, fall = 0, color = [1, 1, 1], twinkle = 0, wait = 0 }) {
      const i = next * 4, born = uniforms.uTime.value + wait; next = (next + 1) % max; written = Math.min(max, written + 1); until = Math.max(until, born + life)
      const s = data.start.array, m = data.move.array, l = data.look.array, t = data.tint.array
      s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + 3] = born; m[i] = vx; m[i + 1] = vy; m[i + 2] = vz; m[i + 3] = life
      l[i] = size; l[i + 1] = grow; l[i + 2] = drag; l[i + 3] = fall; t[i] = color[0]; t[i + 1] = color[1]; t[i + 2] = color[2]; t[i + 3] = twinkle
    },
    update(dt, scale, day) {
      uniforms.uTime.value += dt; uniforms.uScale.value = scale; uniforms.uDay.value = day
      const alive = uniforms.uTime.value < until; object.visible = alive
      if (!alive) { if (uniforms.uTime.value > 600) { uniforms.uTime.value = until = 0; data.start.array.fill(-1e6); data.start.clearUpdateRanges(); data.start.needsUpdate = true } } // Keeps the clock small and exact.
      if (written) {
        for (const name of names) { const a = data[name]; if (written >= max) a.clearUpdateRanges(); else if (from + written <= max) a.addUpdateRange(from * 4, written * 4); else { a.addUpdateRange(from * 4, (max - from) * 4); a.addUpdateRange(0, (from + written - max) * 4) } a.needsUpdate = true }
        from = next; written = 0
      }
    },
    clear() { data.start.array.fill(-1e6); data.start.clearUpdateRanges(); data.start.needsUpdate = true; until = 0; object.visible = false; from = next; written = 0 },
    dispose() { geometry.dispose(); material.dispose() },
  }
}

export const GOLD = [1, .62, .2], WHITE = [1, .95, .85], BLUE = [.2, .42, 1], RED = [1, .13, .08], GREEN = [.2, 1, .32], VIOLET = [.7, .25, 1]
const bright = (color, k) => color.map(v => v * k)

/** One pair of layers in the scene. sound(name, { x, y, z, volume, rate }) is called when something can be heard at its source. */
export function createSparks({ scene, sound = () => {} }) {
  const glow = layer(9000, true), smoke = layer(9000, false), trails = layer(48000, true, true); scene.add(smoke.object, trails.object, glow.object)
  /** A spark with a trail of the given length in seconds, bent along its way when it is long. */
  function streak(x, y, z, vx, vy, vz, { length = .16, parts = 2, ...more }) {
    for (let k = 0; k < parts; k++) for (const end of [k, k + 1]) trails.add(x, y, z, vx, vy, vz, { ...more, size: length * end / parts, grow: (1 - end / parts) ** 1.3 })
  }
  const random = Math.random, waiting = []
  let time = 0
  const later = (seconds, fn) => waiting.push({ at: time + seconds, fn })
  /** kind: 'ball', 'ring', 'willow', 'palm' or 'crackle'. size: radius in metres. */
  function burst(x, y, z, { kind = 'ball', size = 50, color = GOLD, second = null } = {}) {
    const slow = kind === 'willow' || kind === 'palm', drag = slow ? 1.1 : 1.7, speed = size * drag, count = { ball: 170, ring: 90, willow: 120, palm: 16, crackle: 190 }[kind], life = slow ? 4 : 2.3, long = kind === 'crackle' ? .1 : slow ? .75 : .24
    const tilt = random() * 1.2, spin = random() * 6.28
    for (let i = 0; i < count; i++) {
      let a = random() * 6.283, up = random() * 2 - 1, s = Math.sqrt(1 - up * up), dx = s * Math.cos(a), dy = up, dz = s * Math.sin(a)
      if (kind === 'ring') { a = i / count * 6.283; dx = Math.cos(a); dz = Math.sin(a); dy = dz * Math.sin(tilt); dz *= Math.cos(tilt); const c = Math.cos(spin), q = Math.sin(spin), k = dx * c - dz * q; dz = dx * q + dz * c; dx = k } else if (kind === 'palm') dy = Math.abs(dy) * .8 + .15
      const v = speed * (kind === 'ring' ? 1 : .86 + random() * .16), paint = second && i % 2 ? second : color, stay = life * (.75 + random() * .3), fall = slow ? 11 : 6, twinkle = kind === 'crackle' ? .9 : slow ? .45 : 0
      streak(x, y, z, dx * v, dy * v, dz * v, { life: stay, drag, fall, color: bright(paint, slow ? 2.6 : 2.7), twinkle, length: long, parts: slow ? 5 : 2 })
      if (kind === 'palm') for (let k = 0; k < 7; k++) { const j = () => (random() - .5) * 7; streak(x, y, z, dx * v + j(), dy * v + j(), dz * v + j(), { life: stay * .9, drag, fall, color: bright(paint, 2.6), twinkle: .5, length: long, parts: 5 }) }
      glow.add(x, y, z, dx * v, dy * v, dz * v, { life: stay, size: kind === 'palm' ? 1.5 : .8, drag, fall, color: bright(kind === 'crackle' ? WHITE : paint, 2.6), twinkle })
    }
    glow.add(x, y, z, 0, 0, 0, { life: .18, size: size * .5, color: bright(color, 1.6) }); glow.add(x, y, z, 0, 0, 0, { life: 1.1, size: size * 1.5, color: bright(color, .16) })
    for (let i = 0; i < 5; i++) smoke.add(x + (random() - .5) * size * .6, y + (random() - .5) * size * .6, z + (random() - .5) * size * .6, 0, -.6, 0, { life: 6, size: size * .22, grow: size * .5, color: [.42, .42, .45] })
    sound('firework', { x, y, z, volume: Math.min(1, .45 + size / 120), rate: 1.25 - size / 200 }); if (kind === 'crackle') sound('sparkle', { x, y, z, volume: .7 })
  }
  /** A shell climbs from the ground and opens at x, y, z. */
  function shell(x, ground, z, height, look) {
    const climb = 1.35 + height / 260, vx = (random() - .5) * 5, vz = (random() - .5) * 3, drag = .9, reach = (1 - Math.exp(-drag * climb)) / drag, fall = 7, vy = (height + fall * (climb - reach) / drag) / reach
    for (let k = 0; k < 5; k++) streak(x, ground, z, vx + (random() - .5) * 1.4, vy, vz + (random() - .5) * 1.4, { life: climb, drag, fall, color: bright(GOLD, 3), twinkle: k ? .6 : 0, length: .22 + k * .05, parts: 3 })
    glow.add(x, ground, z, vx, vy, vz, { life: climb, size: 1.1, grow: .7, drag, fall, color: bright(GOLD, 3) })
    sound('thump', { x, y: ground, z, volume: .5 }); later(climb, () => burst(x + vx * reach, ground + height, z + vz * reach, look))
  }
  /** An explosion in the sky or on the ground, orange and grey. */
  function blast(x, y, z, size, ground = false) {
    for (let i = 0; i < 90; i++) { const a = random() * 6.283, up = ground ? random() : random() * 2 - 1, s = Math.sqrt(1 - up * up), v = size * (1 + random() * 2.2); const stay = 1.1 + random() * .9; streak(x, y, z, Math.cos(a) * s * v, up * v, Math.sin(a) * s * v, { life: stay, drag: 1.6, fall: 9, color: bright([1, .5, .16], 4.5), length: .14 }); if (i % 2) glow.add(x, y, z, Math.cos(a) * s * v, up * v, Math.sin(a) * s * v, { life: stay, size: size * .03, drag: 1.6, fall: 9, color: bright([1, .5, .16], 3.4) }) }
    // With real fire in the middle, only a short flash and less smoke are left for the flat sprites.
    if (layers.fire) { layers.fire(x, y, z, size, ground); glow.add(x, y, z, 0, 0, 0, { life: .16, size: size * 1.3, color: [4, 3.2, 2] }) }
    else { glow.add(x, y, z, 0, 0, 0, { life: .3, size: size * 1.6, color: [5, 4, 2.6] }); glow.add(x, y, z, 0, 0, 0, { life: 1.1, size: size * .9, color: [2.4, 1, .25] }) }
    for (let i = layers.fire ? 14 : 0; i < 26; i++) { const a = random() * 6.283, v = size * .35 * random(), tone = .16 + random() * .2; smoke.add(x + Math.cos(a) * size * .2, y + (random() - .3) * size * .3, z + Math.sin(a) * size * .2, Math.cos(a) * v, ground ? size * (.15 + random() * .5) : (random() - .5) * v, Math.sin(a) * v, { life: (ground ? 22 : 9) * (.6 + random() * .5), size: size * .16, grow: size * (ground ? .75 : .45), drag: .35, color: [tone, tone, tone * 1.04] }) }
    sound('boom', { x, y, z, volume: Math.min(1, size / 90) })
  }
  const layers = {
    fire: null, // fire(x, y, z, size, ground): set by the game, draws the burning middle of a blast.
    glow, smoke, burst, shell, blast, later,
    update(dt, scale, day) { time += dt; for (let i = 0; i < waiting.length; i++) if (waiting[i].at <= time) { const [{ fn }] = waiting.splice(i--, 1); fn() } glow.update(dt, scale, day); trails.update(dt, scale, day); smoke.update(dt, scale, day) },
    clear() { waiting.length = 0; glow.clear(); trails.clear(); smoke.clear() },
    destroy() { scene.remove(glow.object, trails.object, smoke.object); glow.dispose(); trails.dispose(); smoke.dispose() },
  }
  return layers
}
