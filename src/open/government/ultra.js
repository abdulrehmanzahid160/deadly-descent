// Ultra war: enemy missiles all over the sky, wherever the player is, and whole salvos fired back at them.
// Every missile is destroyed high up, by the player or by the crews. Nothing ever reaches the ground.
import { LAUNCHER_MUZZLE } from '../buildings/battery.js'
import { launchPoints } from './security-sites.js'

export const SALVO = 6, BOUNTY = 200, LOWEST = 120 // Missiles in one salvo; dollars for each hit; metres above the ground where the last ones are stopped.
const MOST = 9, NEAR = 420, SMOKE = [.8, .79, .77], CLEAN = [.92, .92, .95]
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k

export function createUltra({ map, sparks, places, play = () => {}, random = Math.random, onHit = () => {} }) {
  const state = { on: false, missiles: [], shots: [], reload: 0, down: 0 }, rand = (a, b) => a + random() * (b - a)
  const launchers = places.flatMap(launchPoints).map(({ x, z }) => ({ x: x + LAUNCHER_MUZZLE.x, y: map.heightAt(x, z) + LAUNCHER_MUZZLE.y, z: z + LAUNCHER_MUZZLE.z }))
  let wait = 0, siren = 0, serial = 0, turn = 0
  const ground = (x, z) => Math.max(0, map.heightAt(x, z))
  const along = (m, u, out) => { out.x = mix(m.from.x, m.to.x, u); out.y = mix(m.from.y, m.to.y, u ** 1.4); out.z = mix(m.from.z, m.to.z, u); return out }
  const left = m => (1 - m.u) * m.flight

  function spawn({ x, z, vx = 0, vz = 0 }) {
    const a = random() * 6.283, far = rand(110, 850), b = random() * 6.283, back = rand(900, 1500), to = { x: x + vx * 5 + Math.sin(a) * far, z: z + vz * 5 + Math.cos(a) * far }, from = { x: to.x + Math.sin(b) * back, z: to.z + Math.cos(b) * back }
    to.y = ground(to.x, to.z) + rand(LOWEST, LOWEST * 2.2); from.y = Math.max(ground(from.x, from.z), to.y) + rand(480, 760)
    state.missiles.push({ id: ++serial, from, to, u: 0, flight: back / rand(170, 230), x: from.x, y: from.y, z: from.z, last: { ...from }, alive: true, taken: false })
  }
  /** Launchers that stand close by, or else the ones hidden in the fields ahead of the player. */
  function base({ x, z, heading = 0 }) {
    const close = launchers.filter(l => Math.hypot(l.x - x, l.z - z) < NEAR); if (close.length) return close[turn++ % close.length]
    const a = heading + ((turn++ * .618) % 1 - .5) * 1.9, r = rand(130, 260), px = x + Math.sin(a) * r, pz = z - Math.cos(a) * r; return { x: px, y: ground(px, pz) + 2, z: pz }
  }
  function shoot(target, focus, mine, delay = 0) {
    const start = base(focus), far = Math.hypot(target.x - start.x, target.y - start.y, target.z - start.z); let time = clamp(far / 330, 1.3, 3)
    if (target.flight) time = Math.max(.3, Math.min(time, left(target) - delay - .05))
    target.taken = true; state.shots.push({ start, target, t: -delay, time, mine, last: { ...start }, lit: false })
  }
  /** Fires at up to six things in the sky at once: missiles first, then enemy jets. Returns how many went up. */
  function salvo(focus, jets = []) {
    if (!state.on || state.reload > 0) return 0
    const near = (a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z)
    const list = [...state.missiles.filter(m => m.alive && !m.taken && left(m) > 1).sort(near), ...jets.filter(j => j.alive && !j.taken).sort(near)].slice(0, SALVO)
    if (!list.length) return 0
    list.forEach((target, i) => shoot(target, focus, true, i * .13)); state.reload = .7; play('rocket', { volume: .6 }); return list.length
  }
  function trail(last, p, gap, look) {
    const n = Math.min(14, Math.floor(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) / gap)); if (!n) return
    for (let i = 1; i <= n; i++) sparks.smoke.add(mix(last.x, p.x, i / n), mix(last.y, p.y, i / n), mix(last.z, p.z, i / n), rand(-.8, .8), 0, rand(-.8, .8), look)
    last.x = p.x; last.y = p.y; last.z = p.z
  }
  const end = { x: 0, y: 0, z: 0 }, at = { x: 0, y: 0, z: 0 }
  function fly(shot, dt) {
    const { start, target, time } = shot; shot.t += dt; if (shot.t < 0) return true
    if (!shot.lit) { shot.lit = true; for (let i = 0; i < 12; i++) sparks.smoke.add(start.x, start.y - 1.5, start.z, rand(-6, 6), .8, rand(-6, 6), { life: 5, size: 1.4, grow: 6, drag: 1, color: CLEAN }) }
    const rest = Math.max(0, time - shot.t); if (target.flight) along(target, Math.min(1, target.u + rest / target.flight), end); else { end.x = target.x + target.vx * rest; end.y = target.y + target.vy * rest; end.z = target.z + target.vz * rest }
    const k = clamp(shot.t / time, 0, 1) ** 1.4, q = 1 - k, a = q * q, b = 2 * q * k, c = k * k // Straight up first, then over to the target.
    at.x = a * start.x + b * mix(start.x, end.x, .1) + c * end.x; at.y = a * start.y + b * mix(start.y, end.y, .8) + c * end.y; at.z = a * start.z + b * mix(start.z, end.z, .1) + c * end.z
    sparks.glow.add(at.x, at.y, at.z, 0, 0, 0, { life: .07, size: 7, color: [5, 3.8, 2.2] }); trail(shot.last, at, 3.2, { life: 4.5, size: 1.5, grow: 5, color: CLEAN })
    if (shot.t < time) return true
    if (target.alive) { target.alive = false; state.down++; sparks.blast(target.x, target.y, target.z, target.flight ? 62 : 44); if (shot.mine) onHit(target) }
    return false
  }
  function clear() { state.missiles.length = state.shots.length = 0; state.on = false; state.reload = wait = siren = 0 }
  /** on: the mode is chosen and the player is outside. focus: where the player is, with speed and heading. */
  function update(dt, on, focus) {
    if (!on) { if (state.on) clear(); return }
    state.on = true; state.reload = Math.max(0, state.reload - dt)
    if ((wait -= dt) <= 0) { wait = rand(.45, 1.15); if (state.missiles.length < MOST) spawn(focus) }
    if ((siren -= dt) <= 0) { siren = 17; play('airraid', { volume: .3 }) }
    for (const m of state.missiles) {
      if (!m.alive) continue
      m.u = Math.min(1, m.u + dt / m.flight); along(m, m.u, m); sparks.glow.add(m.x, m.y, m.z, 0, 0, 0, { life: .08, size: 10, color: [6, 1.7, .4] }); trail(m.last, m, 4.6, { life: 4.5, size: 2.2, grow: 7, color: SMOKE })
      if (!m.taken && left(m) < 1.7 + (m.id % 4) * .25) { shoot(m, focus, false); play('rocket', { volume: .12 }) }
    }
    for (let i = state.shots.length - 1; i >= 0; i--) if (!fly(state.shots[i], dt)) state.shots.splice(i, 1)
    for (const m of state.missiles) if (m.alive && m.u >= 1) { m.alive = false; sparks.blast(m.x, m.y, m.z, 50) }
    state.missiles = state.missiles.filter(m => m.alive)
  }
  return { state, update, salvo, clear, hud: () => state.on ? { coming: state.missiles.length, loaded: state.reload <= 0, down: state.down } : null }
}
