// Dogfights all over the sky in an ultra war: our fighters against Korvath's, in pairs that chase each other around the player.
// They fly on smooth curves, so many cost little: all jets together are drawn as copies of one model. Pilots always get out by parachute.
import * as THREE from 'three'

const SPEED = 112, GAP = 105, FAR = [330, 540, 780, 1020, 1280], RED = new THREE.Color(.62, .2, .17), OWN = new THREE.Color(1, 1, 1)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

export function createDogfights({ scene, map, sparks, makeJet, bail = () => {}, random = Math.random, count = FAR.length }) {
  const state = { on: false, pairs: [] }, copies = [], reds = [], rand = (a, b) => a + random() * (b - a)
  let source = null, loading = false, lost = false
  const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 }

  function floor(p) { let top = Math.max(0, map.heightAt(p.x, p.z)); for (let i = 0; i < 8; i++) top = Math.max(top, map.heightAt(p.x + Math.sin(i * .785) * p.r * 1.25, p.z + Math.cos(i * .785) * p.r * 1.25)); return top + 190 + p.i * 34 }
  const fresh = red => ({ red, other: true, alive: true, taken: false, tricks: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, pitch: 0, roll: 0, far: 0, ahead: 0, fall: null, last: null, gone: false })
  function arrive(p, focus, first) {
    const angle = first ? p.i * 2.4 + rand(-.4, .4) : random() * 6.283, far = first ? FAR[p.i % FAR.length] : 1500
    Object.assign(p, { a: angle, x: focus.x + Math.sin(angle) * far, z: focus.z + Math.cos(angle) * far, r: rand(230, 320), s: random() * 6.283, spin: random() < .5 ? -1 : 1, bend: random() * 6.283, want: random() < .65 ? -GAP : GAP, next: rand(1, 4), burst: 0, shot: null, rest: 0, look: 1 })
    p.gap = p.want; p.y = p.base = floor(p); p.jets = [fresh(false), fresh(true)]
  }
  function course(p, s, out) { const { r, bend } = p; out.x = p.x + r * Math.sin(s) + r * .16 * Math.sin(2 * s + bend); out.z = p.z + r * Math.cos(s) + r * .16 * Math.cos(2 * s - bend); out.y = p.y + r * .26 * Math.sin(s + bend) + r * .09 * Math.sin(2 * s + 1.7 * bend); return out }
  function pilot(p, jet, off, lift, dt) {
    course(p, p.s, a); course(p, p.s + .01 * p.spin, b); const pace = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / .01, s = p.s + p.spin * off / pace
    course(p, s, a); course(p, s + .01 * p.spin, b); const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, n = Math.hypot(dx, dy, dz) || 1, heading = Math.atan2(dx, -dz), turn = jet.last ? wrap(heading - jet.heading) / Math.max(dt, .001) : 0
    jet.x = a.x; jet.y = a.y + lift; jet.z = a.z; jet.vx = dx / n * SPEED; jet.vy = dy / n * SPEED; jet.vz = dz / n * SPEED; jet.heading = heading; jet.pitch = Math.asin(dy / n)
    jet.roll += (clamp(Math.atan(SPEED * turn / 9.81) * .92, -1.35, 1.35) - jet.roll) * Math.min(1, dt * 3)
  }
  function trail(jet, gap, look) {
    const l = jet.last ??= { x: jet.x, y: jet.y, z: jet.z }, d = Math.hypot(jet.x - l.x, jet.y - l.y, jet.z - l.z), n = Math.min(10, Math.floor(d / gap)); if (!n) return
    for (let i = 1; i <= n; i++) sparks.smoke.add(mix(l.x, jet.x, i / n), mix(l.y, jet.y, i / n), mix(l.z, jet.z, i / n), 0, 0, 0, look); l.x = jet.x; l.y = jet.y; l.z = jet.z
  }
  function flares(jet) { for (let i = 0; i < 9; i++) { const side = (i % 2 ? 1 : -1) * rand(8, 20), c = Math.cos(jet.heading), s = Math.sin(jet.heading); sparks.glow.add(jet.x, jet.y - 1, jet.z, jet.vx * .5 + c * side, -5 - random() * 6, jet.vz * .5 + s * side, { life: 2.4, size: 2.4, grow: 1, drag: .9, fall: 9, wait: Math.floor(i / 2) * .1, color: [7, 4.6, 2] }) } }
  function fight(p, dt) {
    const [own, red] = p.jets; if (!own.alive || !red.alive) { p.shot = null; return }
    const hunter = p.gap > 0 ? red : own, prey = hunter === own ? red : own
    if (p.shot) {
      const m = p.shot; m.t += dt; const k = Math.min(1, m.t / 1.7), g = m.hit ? prey : (m.away ??= k > .55 ? { x: m.prey.x, y: m.prey.y - 22, z: m.prey.z } : null) || m.prey
      const now = { x: mix(m.x, g.x, k * k), y: mix(m.y, g.y, k * k), z: mix(m.z, g.z, k * k) }; sparks.glow.add(now.x, now.y, now.z, 0, 0, 0, { life: .06, size: 3.4, color: [6, 4, 2.2] })
      const n = Math.min(8, Math.ceil(Math.hypot(now.x - m.last.x, now.y - m.last.y, now.z - m.last.z) / 6)); for (let i = 1; i <= n; i++) sparks.smoke.add(mix(m.last.x, now.x, i / n), mix(m.last.y, now.y, i / n), mix(m.last.z, now.z, i / n), 0, 0, 0, { life: 4, size: .9, grow: 3.5, color: [.93, .93, .95] }); m.last = now
      if (!m.hit && !m.flares && k > .4) { m.flares = true; flares(m.prey) }
      if (k >= 1) { p.shot = null; if (m.hit) { m.prey.alive = false; sparks.blast(m.prey.x, m.prey.y, m.prey.z, 40); bail(m.prey) } else { sparks.blast(now.x, now.y, now.z, 15); p.want = -p.want } }
    }
    if (p.burst > 0) { p.burst -= dt; const dx = prey.x - hunter.x, dy = prey.y - hunter.y, dz = prey.z - hunter.z, n = Math.hypot(dx, dy, dz) || 1; for (let i = 0; i < 2; i++) sparks.glow.add(hunter.x + dx / n * 9, hunter.y + dy / n * 9, hunter.z + dz / n * 9, dx / n * 620 + rand(-16, 16), dy / n * 620 + rand(-16, 16), dz / n * 620 + rand(-16, 16), { life: .4, size: 1.1, grow: .5, wait: i * .02, color: [6.5, 4, 1.3] }) }
    if (Math.abs(p.gap) < GAP * .8 || p.shot || (p.next -= dt) > 0) return
    if (random() < .55) { p.burst = .8; p.next = rand(1.5, 3.5) } else { p.shot = { x: hunter.x, y: hunter.y - 1, z: hunter.z, last: { x: hunter.x, y: hunter.y - 1, z: hunter.z }, t: 0, prey, hit: random() < (hunter === own ? .6 : .2) }; p.next = rand(4, 8) }
  }
  function drop(jet, dt) {
    jet.fall ??= { vx: jet.vx, vy: jet.vy, vz: jet.vz, t: 0, side: random() < .5 ? -1 : 1 }; const f = jet.fall
    f.t += dt; f.vy -= 9.81 * dt; f.vx *= 1 - dt * .25; f.vz *= 1 - dt * .25; jet.x += f.vx * dt; jet.y += f.vy * dt; jet.z += f.vz * dt; jet.roll += f.side * 3.2 * dt; jet.pitch = Math.max(-1.2, jet.pitch - dt * .35)
    trail(jet, 7, { life: 6, size: 2.4, grow: 9, color: [.13, .12, .12] }); sparks.glow.add(jet.x, jet.y, jet.z, 0, 0, 0, { life: .1, size: 5, color: [5, 1.7, .4] })
    const low = map.heightAt(jet.x, jet.z); if (jet.y < low || f.t > 14) { sparks.blast(jet.x, Math.max(jet.y, low) + 1, jet.z, 32, true); jet.gone = true }
  }
  async function load() {
    loading = true
    try {
      const body = await makeJet(); if (lost) return
      Object.assign(body, { engine: 1, throttle: .8, gearDown: 0, onGround: false, vx: 0, vy: 0, vz: -SPEED }); body.applyToModel(); const parts = []; body.model.traverseVisible(part => { if (part.isMesh) parts.push(part) })
      for (const part of parts) { const copy = new THREE.InstancedMesh(part.geometry, part.material, count * 2); copy.frustumCulled = copy.castShadow = copy.receiveShadow = false; copy.visible = false; for (let i = 0; i < count * 2; i++) copy.setColorAt(i, i % 2 ? RED : OWN); scene.add(copy); copies.push({ part, copy }) }
      source = body
    } catch (error) { console.warn('No dogfights', error) } finally { loading = false }
  }
  const none = new THREE.Matrix4().makeScale(0, 0, 0)
  function draw() {
    if (!source) return
    state.pairs.forEach((p, i) => p.jets.forEach((jet, k) => {
      const n = i * 2 + k; if (jet.gone) { for (const { copy } of copies) copy.setMatrixAt(n, none); return }
      const { x, y, z, vx, vy, vz, heading, pitch, roll } = jet; Object.assign(source, { x, y, z, vx, vy, vz, heading, pitch, roll }); source.applyToModel(); source.model.updateMatrixWorld(true); for (const { part, copy } of copies) copy.setMatrixAt(n, part.matrixWorld)
    }))
    for (const { copy } of copies) { copy.visible = state.on; copy.instanceMatrix.needsUpdate = true }
  }
  function clear() { state.on = false; state.pairs.length = reds.length = 0; for (const { copy } of copies) copy.visible = false }
  /** on: the mode is chosen and the player is outside. The fights stay around the player, also in a car or a plane. */
  function update(dt, on, focus) {
    if (!on) { if (state.on) clear(); return }
    if (!source && !loading && !copies.length && !lost) load()
    if (!state.on) { state.on = true; for (let i = 0; i < count; i++) { const p = { i }; arrive(p, focus, true); state.pairs.push(p) } }
    reds.length = 0
    for (const p of state.pairs) {
      const gx = focus.x + (focus.vx || 0) * 4 + Math.sin(p.a) * FAR[p.i % FAR.length], gz = focus.z + (focus.vz || 0) * 4 + Math.cos(p.a) * FAR[p.i % FAR.length], d = Math.hypot(gx - p.x, gz - p.z)
      if (d > 2400 || p.jets.every(jet => jet.gone) || (p.jets.some(jet => jet.gone) && (p.rest += dt) > 6)) arrive(p, focus, false)
      else if (d > 1) { const step = Math.min(d, 45 * dt); p.x += (gx - p.x) / d * step; p.z += (gz - p.z) / d * step }
      if ((p.look -= dt) <= 0) { p.look = .8; p.base = floor(p) } p.y += clamp(p.base - p.y, -25 * dt, 40 * dt); p.gap += clamp(p.want - p.gap, -34 * dt, 34 * dt)
      course(p, p.s, a); course(p, p.s + .01, b); p.s += p.spin * SPEED * dt / (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / .01)
      const lift = 26 * (1 - Math.min(1, Math.abs(p.gap) / 70)) // They pass above and below each other when they change places.
      p.jets.forEach((jet, k) => {
        if (jet.gone) return; if (!jet.alive) { drop(jet, dt); return }
        pilot(p, jet, k ? -p.gap / 2 : p.gap / 2, k ? -lift : lift, dt); trail(jet, 13, { life: 3.4, size: .8, grow: 3, color: [.9, .9, .92] }); const c = Math.cos(jet.pitch); sparks.glow.add(jet.x - Math.sin(jet.heading) * 7 * c, jet.y - Math.sin(jet.pitch) * 7, jet.z + Math.cos(jet.heading) * 7 * c, 0, 0, 0, { life: .05, size: 1.7, color: jet.red ? [4, 1.6, .6] : [1.6, 2.4, 5] })
        if (jet.red) reds.push(jet)
      })
      fight(p, dt)
    }
    draw()
  }
  return { state, update, clear, targets: () => state.on ? reds.filter(jet => jet.alive) : [], destroy() { lost = true; clear(); for (const { copy } of copies) { scene.remove(copy); copy.dispose() } } }
}
