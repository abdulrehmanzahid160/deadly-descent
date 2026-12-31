// A missile launch from start to end: the simulation on the big map, and the real thing with countdown, silo, flight and impact.
import * as THREE from 'three'
import { CAPITAL } from '../core/mapData.js'
import { clamp, smoothstep } from '../core/noise.js'
import { estimate, TARGETS, YIELDS } from './country.js'
import { createCloud } from './blast.js'
import { FLASH } from './screens.js'

export const COUNTDOWN = 3, LIFT = 11, FLIGHT = 7, IMPACT = 15, SIM_FLIGHT = 8
const CLOUD_STAYS = 420 // Seconds that the real cloud can be seen on the horizon.

/** Rocket smoke: soft puffs that are pushed about on the processor, a few hundred at most. */
function createSmoke(max = 1500) {
  const position = new Float32Array(max * 3), look = new Float32Array(max * 3), velocity = new Float32Array(max * 3), life = new Float32Array(max), age = new Float32Array(max).fill(1e9), grow = new Float32Array(max)
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('look', new THREE.BufferAttribute(look, 3)); geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
  const uniforms = { uScale: { value: 700 }, uDay: { value: 1 } }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 look; uniform float uScale; varying vec2 vLook; void main() { vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(2. * look.x * uScale / max(.5, -q.z), 1., 800.); vLook = look.yz; }',
    fragmentShader: `uniform float uDay; varying vec2 vLook; void main() { vec2 c = gl_PointCoord * 2. - 1.; float d = length(c); if (d > 1. || vLook.x < .003) discard;
      gl_FragColor = vec4(vec3(.93, .92, .9) * mix(.12, 1., uDay) * (1. - .22 * c.y) + vec3(3.2, 1.2, .3) * vLook.y, vLook.x * smoothstep(1., .2, d));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  })
  const object = new THREE.Points(geometry, material); object.renderOrder = 940; object.visible = false
  let next = 0
  return {
    object, uniforms,
    puff(x, y, z, vx, vy, vz, size, seconds) { const i = next; next = (next + 1) % max; position.set([x, y, z], i * 3); velocity.set([vx, vy, vz], i * 3); age[i] = 0; life[i] = seconds; grow[i] = size },
    update(dt) {
      for (let i = 0; i < max; i++) {
        age[i] += dt; const t = age[i] / life[i], j = i * 3
        if (t >= 1) { look[j + 1] = 0; continue }
        const drag = Math.exp(-1.3 * dt); velocity[j] *= drag; velocity[j + 1] = velocity[j + 1] * drag + .5 * dt; velocity[j + 2] *= drag
        position[j] += velocity[j] * dt; position[j + 1] += velocity[j + 1] * dt; position[j + 2] += velocity[j + 2] * dt
        look[j] = grow[i] * (.6 + 2.6 * Math.sqrt(t)); look[j + 1] = .62 * smoothstep(0, .06, t) * (1 - t) ** 1.4; look[j + 2] = Math.max(0, 1 - age[i] * 2.2)
      }
      geometry.attributes.position.needsUpdate = geometry.attributes.look.needsUpdate = true
    },
    clear() { age.fill(1e9) }, dispose() { geometry.dispose(); material.dispose() },
  }
}

function createMissile() {
  const group = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xeef0f0, roughness: .38 }), black = new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: .5 }), red = new THREE.MeshStandardMaterial({ color: 0xb3241c, roughness: .45 }), grey = new THREE.MeshStandardMaterial({ color: 0x6f777c, metalness: .7, roughness: .35 })
  const part = (material, r0, r1, y, h, seg = 28) => { const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), material); mesh.position.y = y + h / 2; mesh.castShadow = true; group.add(mesh) }
  part(grey, .95, .5, -1, 1.1); part(white, 1.15, 1.15, 0, 8.4); part(black, 1.16, 1.16, 1.2, .5); part(black, 1.16, .92, 8.4, .7); part(white, .92, .92, 9.1, 5); part(red, .93, .93, 9.8, .4); part(black, .92, .7, 14.1, .5); part(white, .7, .7, 14.6, 1.6)
  const nose = new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return new THREE.Vector2(.7 * Math.sqrt(1 - t * t) + .001, 16.2 + t * 2.7) }), 28), black); nose.castShadow = true; group.add(nose)
  for (let i = 0; i < 4; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.7, 1.2), black); fin.position.set(Math.cos(i * Math.PI / 2) * 1.55, .9, Math.sin(i * Math.PI / 2) * 1.55); fin.rotation.y = Math.PI / 2 - i * Math.PI / 2; group.add(fin) }
  const glow = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), flames = []
  for (const [r, l, material] of [[1.25, 17, glow(0xff7a1c, 1.6)], [.8, 11, glow(0xffd28a, 3)], [.45, 6, glow(0xffffff, 5)]]) { const g = new THREE.ConeGeometry(r, l, 20, 1, true); g.rotateX(Math.PI); g.translate(0, -l / 2 - .9, 0); const mesh = new THREE.Mesh(g, material); group.add(mesh); flames.push(mesh) }
  group.visible = false
  return { group, burn(time, on) { flames.forEach((flame, i) => { flame.visible = on; flame.scale.set(1 + Math.sin(time * 53 + i) * .1, 1 + Math.sin(time * 37 + i * 2) * .16, 1) }) }, dispose() { group.traverse(node => { node.geometry?.dispose(); node.material?.dispose() }) } }
}

export function createStrike({ scene, map, screens, country, audio, camera, renderer, tell }) {
  const state = { phase: 'idle', real: false, target: null, targets: [], yield: YIELDS[1], t: 0, silo: 0, result: null } // target: the first of the targets.
  const missiles = [], smoke = createSmoke(), cloud = createCloud({ size: 3600, count: 1500, hazy: .28 }), Y = map.pads.silo.y + .06
  scene.add(smoke.object, cloud.object)
  const silo = i => (state.silo + i) % CAPITAL.silos.length, late = i => i * .7 + Math.floor(i / CAPITAL.silos.length) * 1.4, names = () => state.targets.length > 1 ? `${state.targets.length} targets` : state.target.name
  const lid = new THREE.MeshStandardMaterial({ color: 0x5c655f, roughness: .6, metalness: .4 }), stripe = new THREE.MeshStandardMaterial({ color: 0xd8a51f, roughness: .6 }), hatches = CAPITAL.silos.map(({ x, z }) => [-1, 1].map(side => {
    const group = new THREE.Group(), half = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.55, .5, 32, 1, false, side < 0 ? Math.PI : 0, Math.PI), lid), band = new THREE.Mesh(new THREE.BoxGeometry(.4, .02, 6), stripe); half.position.y = .93; band.position.set(side * .75, 1.19, 0); half.castShadow = true
    group.add(half, band); group.position.set(x, Y, z); scene.add(group); return { group, side, x }
  }))
  let clouds = null, shot = null, time = 0, beeped = -1
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), size = new THREE.Vector2()
  const hatch = (i, open) => { for (const { group, side, x } of hatches[i]) group.position.x = x + side * open * 3.7 }
  const enter = phase => { state.phase = phase; state.t = 0; tell('phase', phase) }
  const flightTime = () => estimate(state.target, state.yield.kt).flight
  /** target: one id, or a list of ids that are all fired at together. */
  function start({ target: wanted, power, real }) {
    const ids = [...new Set([wanted].flat())], targets = ids.map(id => TARGETS.find(item => item.id === id)), [target] = targets
    if (!ids.length || targets.includes(undefined) || busy() || (real && !ids.every(country.canLaunch))) return false
    Object.assign(state, { target, targets, yield: YIELDS.find(item => item.id === power) || YIELDS[1], real: !!real, result: null }); beeped = -1
    screens.show('map'); if (real) { state.silo = country.state.launched % CAPITAL.silos.length; screens.buildSite(target.kind, target.id); while (missiles.length < targets.length) { const missile = createMissile(); scene.add(missile.group); missiles.push(missile) } }
    enter(real ? 'countdown' : 'simulation'); return true
  }
  const busy = () => ['countdown', 'lift', 'flight', 'impact'].includes(state.phase)
  /** Only while the clock is still running. */
  function abort() { if (state.phase !== 'countdown') return false; enter('idle'); state.target = null; state.targets = []; tell('aborted'); return true }
  function skip() { if (state.phase === 'lift') state.t = LIFT + late(state.targets.length - 1); else if (state.phase === 'flight') state.t = FLIGHT; else if (state.phase === 'impact') state.t = Math.max(state.t, IMPACT) }
  function finish() {
    const e = estimate(state.target, state.yield.kt), { targets } = state
    if (targets.length > 1) {
      const base = targets.some(item => item.kind === 'Enemy base')
      state.result = [`${state.real ? 'IMPACT CONFIRMED' : 'SIMULATION'}: ${targets.length} TARGETS`, targets.map(item => item.name).join(', '), `${state.yield.kt} kilotons each`, base ? 'Bases out of action. Expect an answer from Korvath.' : 'Test sites clear. No people inside the zones.', state.real ? 'The next missiles are already in their silos.' : 'Nothing was fired.']; return
    }
    state.result = [state.real ? `IMPACT CONFIRMED: ${state.target.name}` : `SIMULATION: ${state.target.name}`, `${state.yield.kt} kilotons, ${Math.round(e.distance)} km away, ${Math.round(flightTime() / 60)} min of flight`, `${e.rings.map((ring, i) => `${i ? ring.name.toLowerCase() : ring.name} ${ring.km.toFixed(1)} km`).join(', ')}`, e.result, state.real ? 'The next missile is already in its silo.' : 'Nothing was fired.']
  }
  function sky(kind) { // The real cloud beyond the mountains.
    const angle = Math.atan2(state.target.x, -state.target.z), far = 8600; clouds = { t: 0 }; cloud.object.position.set(CAPITAL.house.x + Math.sin(angle) * far, -150, CAPITAL.house.z - Math.cos(angle) * far); cloud.object.scale.setScalar(kind.kt > 500 ? 1.15 : kind.kt > 100 ? .9 : .6)
  }
  function update(dt, night) {
    time += dt; state.t += dt; shot = null
    if (clouds) { clouds.t += dt; if (clouds.t > CLOUD_STAYS) { clouds = null; cloud.object.visible = false } }
    const { phase, t } = state
    if (phase === 'countdown') {
      const left = COUNTDOWN - Math.floor(t); if (left !== beeped) { beeped = left; audio.play('beep', { rate: left <= 3 ? 1.5 : 1 }) }
      if (t >= COUNTDOWN) { if (!state.targets.every(target => country.launch(target.id))) { enter('idle'); return } enter('lift'); audio.play('rocket'); smoke.object.visible = true }
    } else if (phase === 'lift') {
      const count = state.targets.length, many = count > 1; let top = 0
      for (let i = 0; i < count; i++) {
      const missile = missiles[i], { x, z } = CAPITAL.silos[silo(i)], own = t - late(i), fire = own - 2.1, h = fire > 0 ? .5 * 8.5 * fire * fire : 0; if (own < 0) continue
      if (i < CAPITAL.silos.length) hatch(silo(i), smoothstep(.1, 1.7, own))
      if (!missile.group.visible) { missile.group.visible = true; if (i) audio.play('rocket', { volume: .7 }) }
      missile.group.position.set(x, Y - 17.6 + h, z); missile.group.rotation.z = -smoothstep(4.5, 11, own) * .12; missile.burn(time, fire > -.35)
      if (fire > -.4) { const n = Math.min(12, Math.ceil(dt * 150 / Math.sqrt(count))); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, low = Math.max(0, 1 - h / 60), out = 9 + Math.random() * 15; if (Math.random() < low) smoke.puff(x + Math.cos(a) * 3, Y + .8, z + Math.sin(a) * 3, Math.cos(a) * out, 1 + Math.random() * 4, Math.sin(a) * out, 2.6 + Math.random() * 2, 4 + Math.random() * 3); else smoke.puff(x + (Math.random() - .5) * 1.6, Math.max(Y, Y - 20 + h - Math.random() * 7), z + (Math.random() - .5) * 1.6, (Math.random() - .5) * 3, -9 - Math.random() * 6, (Math.random() - .5) * 3, 1.7 + Math.random(), 5 + Math.random() * 3) } }
      top += Math.min(h, 420) / count
      }
      const { x, z } = CAPITAL.silos[state.silo], fire = t - 2.1; top = Y + Math.max(1, top - 4)
      if (many) { // From further away, with all silos in the picture.
        const [a, , , b] = CAPITAL.silos, cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, k = smoothstep(3, 6, t); eye.set(cx + 48 + k * 52, Y + 15 - k * 8, cz + 50 + k * 42); aim.set(cx, Y + 3 + (top - Y) * k, cz)
      } else if (t < 2.6) { eye.set(x + 17, Y + 9 - t * .6, z + 21); aim.set(x, Y + .8, z) } else { eye.set(x + 74, Y + 5.5, z + 66); aim.set(x, Y + 6, z).lerp(new THREE.Vector3(x, top, z), smoothstep(2.6, 5, t)) }
      const shake = fire > 0 ? .5 * Math.exp(-fire * .5) : 0; eye.x += Math.sin(time * 67) * shake; eye.y += Math.sin(time * 83) * shake
      shot = { eye, aim, fov: many ? 58 : t < 2.6 ? 50 : 46 }
      if (t >= LIFT + late(count - 1)) { for (const missile of missiles) missile.group.visible = false; smoke.object.visible = false; smoke.clear(); hatches.forEach((_, i) => hatch(i, 0)); enter('flight') }
    } else if (phase === 'flight') { if (t >= FLIGHT) { screens.show('drone'); enter('impact') } }
    else if (phase === 'impact') {
      if (t > FLASH && t - dt <= FLASH) { audio.play('boom'); sky(state.yield); tell('impact') }
      if (t >= IMPACT) { screens.show('map'); finish(); enter('result'); tell('struck', state.targets) }
    } else if (phase === 'simulation' && t >= SIM_FLIGHT + 2.2 && !state.result) { finish(); tell('simulated', state.target) }
    if (smoke.object.visible) smoke.update(dt)
    renderer.getDrawingBufferSize(size); const scale = size.y / (2 * Math.tan(camera.fov * Math.PI / 360)); smoke.uniforms.uScale.value = cloud.uniforms.uScale.value = scale; smoke.uniforms.uDay.value = cloud.uniforms.uDay.value = 1 - night
    if (clouds) { cloud.object.visible = !country.indoors; cloud.uniforms.uTime.value = 6 + clouds.t * .55; cloud.uniforms.uFade.value = 1 - smoothstep(CLOUD_STAYS - 70, CLOUD_STAYS, clouds.t); if (cloud.uniforms.uHaze.value && scene.fog) cloud.uniforms.uHaze.value.copy(scene.fog.color) }
  }
  /** What the big map should show now. */
  function view() {
    const { phase, t, target, real } = state, base = { time, target, targets: state.targets, real: real && phase !== 'idle', result: state.result, alarm: busy() }
    if (phase === 'countdown') return { ...base, title: `LAUNCH ORDER  /  ${names().toUpperCase()}`, big: { top: 'LAUNCH IN', main: String(Math.max(0, COUNTDOWN - Math.floor(t))).padStart(2, '0'), under: state.targets.length > 1 ? `${state.targets.length} MISSILES   ${state.yield.kt} KT EACH` : `TARGET ${target.name.toUpperCase()}   SILO ${state.silo + 1}   ${state.yield.kt} KT` } }
    const from = { size: Math.cbrt(state.yield.kt / 150) * 1.1, list: [0, 1, 2] }
    if (phase === 'flight' || phase === 'impact') { const u = clamp(t / FLIGHT, 0, 1); return { ...base, title: `${state.targets.length > 1 ? 'MISSILES' : 'MISSILE'} IN FLIGHT  /  ${names().toUpperCase()}`, flight: phase === 'impact' ? 1 : u, left: (1 - u) * flightTime() } }
    if (phase === 'simulation') { const u = clamp(t / SIM_FLIGHT, 0, 1); return { ...base, title: `SIMULATION  /  ${target.name.toUpperCase()}`, flight: u, left: (1 - u) * flightTime(), rings: u >= 1 ? { ...from, from: time - (t - SIM_FLIGHT) } : null } }
    if (phase === 'result') return { ...base, title: `STRIKE REPORT  /  ${names().toUpperCase()}`, flight: 1, left: 0, rings: { ...from, from: time - 10 } }
    return base
  }
  return {
    state, start, abort, skip, update, view, busy, get shot() { return shot }, get outside() { return state.phase === 'lift' }, get cloudy() { return !!clouds }, get names() { return state.target ? names() : '' },
    clear() { if (!busy()) { state.phase = 'idle'; state.target = null; state.targets = []; state.result = null; screens.show('map') } },
    destroy() { scene.remove(smoke.object, cloud.object); for (const missile of missiles) { scene.remove(missile.group); missile.dispose() } smoke.dispose(); cloud.dispose(); for (const pair of hatches) for (const { group } of pair) { scene.remove(group); group.traverse(node => node.geometry?.dispose()) } lid.dispose(); stripe.dispose() },
  }
}
