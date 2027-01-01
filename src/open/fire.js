// Fire with a real inside: every explosion, burning wreck and muzzle flash is a box in the world, and the shader walks through
// it along the line of sight, adding up glow and smoke from a small block of noise. One lamp follows the strongest fire.
import * as THREE from 'three'
import { clamp, seeded, smoothstep } from './core/noise.js'

const POOL = 10, JETS = 3, STEPS = { low: 13, medium: 24, high: 32 }, PACE = { low: 1.55, medium: 1, high: .85 }, BALL = 0, FLAMES = 1, JET = 2
const WIND_X = .92, WIND_Z = .39 // The same direction as the smoke of the sparks.

const vertexShader = /* glsl */`
  uniform vec3 uCentre, uHalf; uniform float uDepthY, uFront, uNear; varying vec3 vAt; flat varying vec3 vEye; flat varying vec4 vGap;
  void main() {
    vAt = uCentre + position * uHalf; vEye = inverse(modelViewMatrix)[3].xyz;
    vec4 q = projectionMatrix * modelViewMatrix * vec4(vAt, 1.);
    // The whole box gets one depth, a bit in front of the middle of the fire: what is nearer hides it, and neither the ground nor a wreck inside cuts it in two.
    float z = min((modelViewMatrix * vec4(0., uDepthY, 0., 1.)).z + uFront, -uNear);
    q.z = (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z * q.w; gl_Position = q;
    vGap = -vec4(modelViewMatrix[0][2], modelViewMatrix[1][2], modelViewMatrix[2][2], modelViewMatrix[3][2] - z) / length(modelViewMatrix[0].xyz); // How far a point lies behind that depth.
  }`
const fragmentShader = /* glsl */`
  uniform sampler3D uNoise; uniform int uKind, uSteps; uniform vec3 uCentre, uHalf, uSeed; uniform float uDay, uGlow, uTick, uDetail, uPace, uHeat, uRoll, uScroll, uThin, uSoft, uRadius, uLift, uGround, uSpread;
  varying vec3 vAt; flat varying vec3 vEye; flat varying vec4 vGap;
  const vec3 SUN = vec3(.48, .8, .36);
  /** Light of glowing soot, far above 1 when hot: .25 dark red, .5 orange, 1 yellow, 1.4 nearly white. */
  vec3 glowing(float t) { t = clamp(t, 0., 1.5); return uGlow * pow(t, 2.6) * vec3(1., .44 * pow(t, 1.3), .08 * t * t * t); }
  vec4 cloud(vec3 p) { return textureLod(uNoise, p, 0.); }

  // Each shape gives: dense 0..1, heat, lit 0..1 (light from above on the smoke), and how far it is safe to walk on.
  // The ball returns how deep the point lies below its surface, in radii; the soft ones always 0.
  float ball(vec3 p, out float dense, out float heat, out float lit, out float walk) {
    vec3 q = (p - vec3(0., uLift, 0.)) / uRadius; float ring = length(q.xz), d = length(vec2(ring, q.y * (q.y < 0. ? 1.3 : 1.))) - 1., y = p.y / uRadius, worn = uThin * (uGround > .5 ? mix(.1, 1., smoothstep(.2, 1.1, p.y / uLift)) : 1.), reach = .5 - worn * .4; dense = heat = lit = 0.;
    if (uGround > .5) { // The stem it pulls up from the ground, and the low skirt of dust that runs outwards.
      float foot = 1. / (1. + y * 4.), stem = max(ring - .28 - .24 * uThin - .5 * foot * foot, q.y), skirt = length(vec2(max(ring - .5 - uSpread, 0.), y * 2.6)) - .3, k = max(.4 - abs(d - stem), 0.);
      d = min(min(d, stem) - k * k * .6, skirt);
    }
    if (d > reach) { walk = (d - reach + .05) * uRadius; return -1.; }
    // The cloud turns over itself like a smoke ring: up in the middle, down at the rim.
    vec2 v = vec2(ring - .62, q.y); float turn = uRoll * smoothstep(0., .45, ring) / (1. + 3. * dot(v, v)), e = 1. / (1. + turn * turn), c = (1. - turn * turn) * e, s = 2. * turn * e;
    v = vec2(v.x * c + v.y * s, v.y * c - v.x * s); vec3 n = vec3(q.xz * clamp((v.x + .62) / max(ring, .05), .7, 1.5), v.y).xzy; n.y -= uScroll;
    vec4 a = cloud(n * .27 + uSeed); vec3 w = n + (a.rab - .5) * vec3(.42, .42, .3); vec4 b = cloud(w * .6 + uSeed.zxy);
    float puff = b.g - .54, h = (a.r + a.a - 1.) * .52 + puff * .62 - d - worn * .5; lit = b.b - .5;
    if (uDetail > .5 && h > -.16) { vec4 f = cloud(w * 1.9 + (b.rar - .5) * .16 + uSeed.yzx); puff += (f.g - .54) * .42; h += (f.g - .54) * .22; lit += (f.b - .5) * .5; }
    dense = clamp(h * uSoft, 0., 1.); dense *= dense; walk = (h < 0. ? max(-h * .6, .042) : mix(.075, .115, uThin)) * uRadius; if (dense <= 0.) return h;
    // Soot gathers on the round tops; between them one looks into the fire.
    heat = uHeat * (.4 + .75 * clamp(h * 1.5, 0., 1.) - 1.55 * puff - .16 * q.y); if (uGround > .5) heat *= mix(.4, 1., smoothstep(.02, .3, y)) * (1. - .7 * smoothstep(.85, 1.2, ring) * smoothstep(.6, .3, y));
    lit = clamp(.4 + lit * 1.5 + dot(q, SUN) * .42, 0., 1.); return h;
  }
  float flames(vec3 p, out float dense, out float heat, out float lit, out float walk) {
    float r = length(p.xz), y = p.y, wide = 1.05 + .24 * y; dense = heat = lit = 0.; walk = .065 + .022 * y; if (r > wide) { walk = max(walk, (r - wide) * .8); return 0.; }
    vec3 n = vec3(p.x, y * .42 - uScroll, p.z); vec4 a = cloud(n * .36 + uSeed); vec3 w = n; w.xz += (a.ra - .5) * (.35 + .3 * y); vec4 b = cloud(w * .85 + uSeed.zxy); if (uDetail > .5) b = mix(b, cloud(w * 2.1 + uSeed.yzx), .3);
    vec2 off = p.xz + (a.ra - .5) * .6 * y; float body = length(off), tongue = 1. - abs(b.r * 2. - 1.) * 1.9;
    float fire = 1. - body / mix(1., .42, clamp(y * .45, 0., 1.)) * 1.15 - y * .48 + tongue * .95 * clamp(1.2 - .32 * y, 0., 1.), smoke = .95 - body / (.5 + .25 * y) + (b.g - .54) * 2.1;
    fire = clamp(fire * 1.3, 0., 1.) * uHeat; smoke = clamp(smoke, 0., 1.) * smoothstep(.7, 1.9, y) * smoothstep(1., .5, y / (uCentre.y + uHalf.y)) * uHeat;
    dense = max(fire * .5, smoke); heat = smoothstep(0., .22, fire) * (.31 + .33 * fire - y * .03); lit = clamp(.4 + (b.b - .5) * 1.4 + dot(off, SUN.xz) * .5, 0., 1.); return 0.;
  }
  float jet(vec3 p, out float dense, out float heat, out float lit, out float walk) {
    float r = length(p.xz), y = p.y / uRadius; dense = heat = 0.; lit = .5; walk = .028 + .02 * smoothstep(.1, .5, y); if (r > .5) { walk = max(walk, (r - .45) * .8); return 0.; }
    vec3 n = vec3(p.x, p.y * .45 - uScroll, p.z); vec4 a = cloud(n * .9 + uSeed), b = cloud(n * 2.3 + uSeed.zxy + (a.rab - .5) * .4);
    float wide = .075 + .27 * smoothstep(.08, .7, y) * smoothstep(1.3, .75, y), h = 1. - r / wide + (b.g - .54) * 2. + (a.r - .5) * 1.1 - smoothstep(.8, 1.15, y);
    dense = clamp(h * 1.6, 0., 1.) * (1. - uThin); heat = uHeat * (.52 + .55 * clamp(h, 0., 1.) - (b.g - .54) * .8 - .26 * y); return 0.;
  }
  void main() {
    vec3 dir = normalize(vAt - vEye) + 1e-6, lo = (uCentre - uHalf - vEye) / dir, hi = (uCentre + uHalf - vEye) / dir, near = min(lo, hi), away = max(lo, hi);
    float t = max(max(near.x, max(near.y, near.z)), 0.), far = min(away.x, min(away.y, away.z)), left = 1.; vec3 sum = vec3(0.);
    // Every pixel walks with slightly different steps, which turns bands into fine grain.
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTick * 5.588, vec2(.06711056, .00583715)))), dense, heat, lit, walk, before = 0., last = 0.; t += grain * .05 * uRadius;
    for (int i = 0; i < uSteps; i++) {
      if (t > far || left < .05) break;
      vec3 p = vEye + dir * t; float deep = uKind == ${BALL} ? ball(p, dense, heat, lit, walk) : uKind == ${FLAMES} ? flames(p, dense, heat, lit, walk) : jet(p, dense, heat, lit, walk);
      // Went through the surface: back to about where it is, so that neighbouring pixels agree and the edge does not break up into dots.
      if (deep > 0. && last < -.015) { t -= before * deep / (deep - last) * (1. - grain * min(1., .22 + uThin * 2.)); last = 0.; continue; }
      walk *= uPace * (.91 + .18 * grain) * (1. + .03 * float(i)); last = deep; before = walk;
      if (dense > 0.) {
        float up = clamp(p.y / (uCentre.y + uHalf.y), 0., 1.), thick = uKind == ${BALL} ? 17. / uRadius : uKind == ${FLAMES} ? 5. : 16.;
        if (uGround > .5) dense *= smoothstep(0., .1, p.y); // Melts into the ground instead of ending in a line.
        float veil = left * (1. - exp(-dense * (1. - uThin * uThin) * walk * thick)), burning = smoothstep(.17, .4, heat);
        float dust = uGround * smoothstep(.4, 0., p.y / uRadius);
        vec3 smoke = mix(mix(vec3(.036, .03, .027), vec3(.13, .12, .112), uThin), vec3(.17, .145, .12), dust) * (uDay * (vec3(2.3, 2.1, 1.85) * lit * lit + vec3(.38, .46, .58) * (.35 + .65 * up)) + vec3(.012, .016, .026));
        smoke += uHeat * uHeat * (uKind == ${FLAMES} ? .4 : 1.) * vec3(.2, .045, .006) * (1. - up) * (1. - lit); // The fire below shines into it.
        sum += veil * mix(smoke, glowing(heat), burning); left -= veil;
      }
      t += walk;
    }
    float alpha = 1. - left, seen = min(1., alpha / .95); if (alpha < .004) discard;
    // The ground hides what lies in front of the depth of the box. Fades out towards that line, so that it does not show.
    if (uGround > .5 && dir.y < 0.) seen *= smoothstep(0., .3 * uRadius, dot(vGap, vec4(vEye - dir * vEye.y / dir.y, 1.)));
    gl_FragColor = vec4(sum / alpha, seen);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

/** A block of noise that repeats in all directions. Red, alpha: soft swirls. Green: round puffs with sharp creases between them. Blue: how the sun falls on those puffs. */
function noiseBlock() {
  const size = 32, data = new Uint8Array(size ** 3 * 4), random = seeded(4711), [swirl, puffs, other] = [0, 1, 2].map(() => new Float32Array(size ** 3))
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10)
  for (const [cells, soft, puff] of [[4, .68, .68], [8, .32, .32]]) {
    const count = cells ** 3, slope = new Float32Array(count * 3).map(() => random() * 2 - 1), slant = new Float32Array(count * 3).map(() => random() * 2 - 1), point = new Float32Array(count * 3).map(random), cell = size / cells
    const at = (x, y, z) => (x + cells) % cells + cells * ((y + cells) % cells + cells * ((z + cells) % cells))
    for (let k = 0, i = 0; k < size; k++) for (let j = 0; j < size; j++) for (let l = 0; l < size; l++, i++) {
      const x = (l + .5) / cell, y = (j + .5) / cell, z = (k + .5) / cell, xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi, u = fade(fx), v = fade(fy), w = fade(fz)
      let sum = 0, more = 0, closest = 9
      for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
        const o = at(xi + a, yi + b, zi + c) * 3, dx = a + point[o] - fx, dy = b + point[o + 1] - fy, dz = c + point[o + 2] - fz, d = dx * dx + dy * dy + dz * dz
        if (d < closest) closest = d
        if (a < 0 || b < 0 || c < 0) continue
        const share = (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); sum += share * (slope[o] * (fx - a) + slope[o + 1] * (fy - b) + slope[o + 2] * (fz - c)); more += share * (slant[o] * (fx - a) + slant[o + 1] * (fy - b) + slant[o + 2] * (fz - c))
      }
      swirl[i] += sum * soft; other[i] += more * soft; puffs[i] -= Math.sqrt(closest) * puff
    }
  }
  for (const [list, channel] of [[swirl, 0], [puffs, 1], [other, 3]]) {
    let low = Infinity, high = -Infinity
    for (const v of list) { if (v < low) low = v; if (v > high) high = v }
    for (let i = 0; i < list.length; i++) data[i * 4 + channel] = (list[i] - low) / (high - low) * 255
  }
  // Lit where the puff gets thinner towards the sun, two voxels up and one aside. Worked out here it costs the shader nothing.
  const wrap = v => v & size - 1
  for (let z = 0, i = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++, i++) data[i * 4 + 2] = clamp(128 + (data[i * 4 + 1] - data[(wrap(x + 1) + size * (wrap(y + 2) + size * wrap(z + 1))) * 4 + 1]) * 1.4, 0, 255)
  const texture = new THREE.Data3DTexture(data, size, size, size)
  texture.format = THREE.RGBAFormat; texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping; texture.needsUpdate = true
  return texture
}

export function createFire({ scene, random = Math.random }) {
  const noise = noiseBlock(), geometry = new THREE.BoxGeometry(2, 2, 2), group = new THREE.Group(), burning = new Map(), up = new THREE.Vector3(0, 1, 0), aim = new THREE.Vector3()
  const shared = { uNoise: { value: noise }, uDay: { value: 1 }, uGlow: { value: 10.5 }, uTick: { value: 0 }, uSteps: { value: STEPS.medium }, uDetail: { value: 1 }, uPace: { value: PACE.medium }, uNear: { value: .2 } }
  // Always in the scene, dark when nothing burns: a lamp that comes and goes would rebuild every material.
  const light = new THREE.PointLight(0xff8234, 0, 0, 2), stats = { active: 0, blasts: 0, burns: 0, jets: 0, reused: 0, light: 0 }
  group.name = 'fire'; group.add(light); scene.add(group)
  const slots = Array.from({ length: POOL }, () => {
    const u = { uKind: { value: 0 }, uCentre: { value: new THREE.Vector3() }, uHalf: { value: new THREE.Vector3(1, 1, 1) }, uSeed: { value: new THREE.Vector3() } }
    for (const name of ['uHeat', 'uRoll', 'uScroll', 'uThin', 'uSoft', 'uRadius', 'uLift', 'uGround', 'uSpread', 'uDepthY', 'uFront']) u[name] = { value: 0 }
    const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...u, ...shared }, transparent: true, depthWrite: false, side: THREE.BackSide })
    const mesh = new THREE.Mesh(geometry, material); mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 950; group.add(mesh)
    return { mesh, u, kind: -1, key: null, x: 0, y: 0, z: 0, size: 1, age: 0, life: 1, level: 0, idle: 0, ground: false, power: 0, flicker: 0 }
  })
  let time = 0, holder = null, shine = 0

  function release(slot) { if (slot.key !== null) burning.delete(slot.key); slot.kind = -1; slot.key = null; slot.power = 0; slot.mesh.visible = false; if (holder === slot) holder = null }
  /** How much would be missed if this one went: big and young is worth the most. */
  const worth = slot => slot.kind === FLAMES ? slot.size * (slot.idle < .1 ? Math.max(slot.level, .6) : slot.level) : slot.size * (1 - slot.age / slot.life)
  function take(kind, least = Infinity) {
    let best = null, low = least
    for (const slot of slots) { if (slot.kind < 0) { best = slot; break } const value = worth(slot); if (value < low) { low = value; best = slot } }
    if (!best) return null
    if (best.kind >= 0) { release(best); stats.reused++ }
    best.kind = kind; best.age = best.level = best.idle = 0; best.ground = false; best.flicker = random() * 50
    best.u.uKind.value = kind; best.u.uSeed.value.set(random(), random(), random()); best.mesh.quaternion.identity()
    return best
  }
  function place(slot, x, y, z, size) { slot.x = x; slot.y = y; slot.z = z; slot.size = size; slot.mesh.position.set(x, y, z); slot.mesh.scale.setScalar(size) }

  /** size: radius of the ball of fire in metres. y is the ground when ground is true, otherwise the middle. */
  function explode(x, y, z, size, { ground = true } = {}) {
    const slot = take(BALL); place(slot, x, y, z, size); slot.ground = ground; slot.life = clamp(1.7 * size ** .34, 2.2, 6.5); shape(slot)
  }
  /** Call every frame for as long as something burns; it dies down by itself afterwards. key: anything unique. */
  function burn(key, x, y, z, size = 1.6) {
    let slot = burning.get(key)
    if (!slot) { slot = take(FLAMES, size * .5); if (!slot) return; slot.key = key; burning.set(key, slot) } // Small flames never push out a big explosion.
    place(slot, x, y, z, size); slot.idle = 0
  }
  /** size: length of the flame in metres. */
  function muzzle(x, y, z, dx, dy, dz, size = 2) {
    let shots = 0, oldest = null // A machine gun must not use up the whole pool.
    for (const other of slots) if (other.kind === JET) { shots++; if (!oldest || other.age > oldest.age) oldest = other }
    if (shots >= JETS) { release(oldest); stats.reused++ }
    const slot = take(JET); place(slot, x, y, z, size); slot.life = .27; aim.set(dx, dy, dz); if (aim.lengthSq() > 1e-6) slot.mesh.quaternion.setFromUnitVectors(up, aim.normalize()); shape(slot)
  }

  /** Everything the shader needs to know about this moment of the fire. */
  function shape(slot) {
    const { u, kind, size, age } = slot, k = age / slot.life
    u.uGround.value = slot.ground ? 1 : 0
    if (kind === BALL) {
      const swell = 1 - Math.exp(-17 * k), R = .14 + .8 * swell + .55 * k, lift = slot.ground ? R * .42 + 1.45 * k : .55 * k * k, top = lift + R * 1.48, low = slot.ground ? 0 : lift - R * 1.48
      u.uRadius.value = R; u.uLift.value = lift; u.uHeat.value = 1.05 * Math.exp(-1.2 * k - 3 * k * k) + .6 * Math.exp(-60 * k); u.uThin.value = smoothstep(.34, 1, k); u.uSoft.value = 10 - 6 * smoothstep(.1, .7, k); u.uSpread.value = .55 * swell + .3 * k
      u.uRoll.value = .6 * (1 - Math.exp(-2.5 * k)); u.uScroll.value = k * .7; u.uCentre.value.set(0, (top + low) / 2, 0); u.uHalf.value.set(R * 1.48, (top - low) / 2, R * 1.48)
      u.uDepthY.value = lift; u.uFront.value = R * .8 * size; slot.power = size * size * 30 * Math.exp(-5.5 * k) * Math.min(1, age * 30) * (1 - smoothstep(.5, .8, k))
    } else if (kind === FLAMES) {
      u.uRadius.value = 1; u.uHeat.value = slot.level; u.uThin.value = .2; u.uScroll.value = age * 1.25; u.uCentre.value.set(0, 2.3, 0); u.uHalf.value.set(1.9, 2.3, 1.9)
      u.uDepthY.value = .6; u.uFront.value = 1.1 * size; slot.power = size * size * 24 * slot.level
    } else {
      const R = .45 + .55 * (1 - Math.exp(-14 * k)); u.uRadius.value = R; u.uHeat.value = 1.65 * Math.exp(-2.4 * k); u.uThin.value = smoothstep(.4, 1, k); u.uScroll.value = k * .9
      u.uCentre.value.set(0, R * .62, 0); u.uHalf.value.set(.5, R * .64, .5); u.uDepthY.value = R * .5; u.uFront.value = .3 * size; slot.power = size * size * 30 * (1 - k) ** 2
    }
  }

  function update(dt, camera, { night = 0, wind = 0 } = {}) {
    time += dt; night = clamp(night, 0, 1); shared.uDay.value = 1 - night * .97; shared.uGlow.value = 10.5 - night * 3.8 // The picture is exposed longer at night.
    if (dt > 0) shared.uTick.value = (shared.uTick.value + 1) % 64
    if (camera) shared.uNear.value = camera.near * 1.1
    let best = null, most = 0; stats.active = stats.blasts = stats.burns = stats.jets = 0
    for (const slot of slots) {
      if (slot.kind < 0) continue
      slot.age += dt
      if (slot.kind === FLAMES) { slot.idle += dt; slot.level = clamp(slot.level + (slot.idle > dt + .06 ? -dt / .5 : dt / .35), 0, 1); if (slot.level <= 0 && dt > 0) { release(slot); continue } } else if (slot.age >= slot.life) { release(slot); continue }
      shape(slot); stats.active++; if (slot.kind === BALL) stats.blasts++; else if (slot.kind === FLAMES) stats.burns++; else stats.jets++
      // The wind pushes the top over. Leaning the box itself costs the shader nothing.
      const { mesh } = slot, lean = slot.kind === JET ? 0 : clamp(wind * (slot.kind === FLAMES ? .06 : .05 * slot.age / slot.size), -.7, .7); mesh.updateMatrix()
      if (lean) { const e = mesh.matrix.elements; e[4] += WIND_X * lean * slot.size; e[6] += WIND_Z * lean * slot.size }
      mesh.matrixWorldNeedsUpdate = true; mesh.visible = true
      let score = slot.power
      if (camera) { const dx = slot.x - camera.position.x, dz = slot.z - camera.position.z; score /= 1 + (dx * dx + dz * dz) / 6400 }
      if (slot === holder) score *= 1.3 // So that the lamp does not jump between two equal fires.
      if (score > most) { most = score; best = slot }
    }
    if (best !== holder) { holder = best; if (best) shine = 0 }
    if (holder) {
      const t = time * 9 + holder.flicker, flicker = .84 + .1 * Math.sin(t * 2.1) + .09 * Math.sin(t * 3.7 + 1.3) + .05 * Math.sin(t * 7.9)
      shine += (1 - shine) * Math.min(1, dt * 30); light.intensity = holder.power * flicker * shine * (1 + night * 1.4)
      const high = holder.size * (holder.kind === BALL ? holder.u.uLift.value + .6 : .9)
      if (holder.kind === JET) light.position.copy(aim.set(0, .6 * holder.size, 0).applyQuaternion(holder.mesh.quaternion)).add(holder.mesh.position)
      else light.position.set(holder.x + Math.sin(t * .9) * holder.size * .12, holder.y + high, holder.z + Math.cos(t * 1.1) * holder.size * .12)
    } else { light.intensity = light.intensity > .5 ? light.intensity * Math.max(0, 1 - dt * 12) : 0; shine = 0 }
    stats.light = light.intensity
  }
  return {
    group, light, stats, explode, burn, muzzle, update,
    setQuality(quality) { shared.uSteps.value = STEPS[quality] ?? STEPS.medium; shared.uPace.value = PACE[quality] ?? PACE.medium; shared.uDetail.value = quality === 'low' ? 0 : 1 },
    clear() { for (const slot of slots) if (slot.kind >= 0) release(slot); holder = null; shine = 0; light.intensity = 0; stats.active = stats.blasts = stats.burns = stats.jets = stats.light = 0 },
    destroy() { this.clear(); scene.remove(group); geometry.dispose(); noise.dispose(); for (const { mesh } of slots) mesh.material.dispose() },
  }
}
