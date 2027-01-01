// Public works: the president orders skyscrapers, pays for them from the treasury, and can watch them grow. Finished towers pay rent.
// towers/ designs and draws them; here are the money, the camera and the party on the roof.
import * as THREE from 'three'
import { clamp, lerp, smoothstep } from '../core/noise.js'

export const RENT = .06 // Share of its price that a finished tower brings in every hour.
const STAY = 9 // Seconds to go on looking at a finished tower.
const COLOURS = [[1, .58, .13], [1, .2, .12], [.28, .75, 1], [.68, .9, .15], [1, .33, .65]]

/** towers: see createTowers(). toast(text), save() and refresh() reach the player; sparks makes the fireworks; random is for tests. */
export function createWorks({ towers, country, map, sparks, toast = () => {}, save = () => {}, refresh = () => {}, random = Math.random }) {
  const watch = { id: null, t: 0, after: 0, angle: 0 }, shot = { eye: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 48 }, seeds = {}
  const plot = id => towers.plots.find(p => p.id === id), built = p => p.built ? towers.preview(p.id, p.built.seed, p.built.style) : null
  const seedOf = id => seeds[id] ??= 1 + Math.floor(random() * 1e6)
  function count() { country.state.rent = towers.plots.reduce((sum, p) => sum + (p.built && p.progress >= 1 ? built(p).cost * RENT : 0), 0) }
  /** What would stand on this plot; the same answer until it is ordered or the architect is asked again. */
  const offer = (id, style) => plot(id) && !plot(id).built ? towers.preview(id, seedOf(id), style) : null
  function order(id, style) {
    const plan = offer(id, style); if (!plan) return null
    if (country.state.treasury < plan.cost) { toast('Not enough money in the treasury'); return null }
    if (towers.plots.some(p => p.built && p.progress < 1)) { toast('The builders are still busy. One tower at a time'); return null }
    if (!towers.order(id, { seed: seedOf(id), style })) return null
    country.state.treasury -= plan.cost; delete seeds[id]; look(id); save(); return plan
  }
  function look(id) { if (!plot(id)?.built) return false; Object.assign(watch, { id, t: 0, after: 0, angle: plot(id).heading + 2.5 }); aim(0); return true }
  function tearDown(id) { const p = plot(id); if (!p?.built || p.progress < 1) return false; towers.tearDown(id); count(); save(); return true }
  /** Called by the game for what happens at a building site. */
  function event(name, { id, x, y, z }) {
    if (name !== 'done') return
    const plan = built(plot(id)); count(); country.state.mood = clamp(country.state.mood + 3, 0, 100); toast(`${plan.name} is finished: ${plan.floors} floors, ${Math.round(plan.height)} m`)
    for (let i = 0; i < 9; i++) sparks?.later(.3 + i * .55, () => sparks.burst(x + (random() - .5) * 60, y + 22 + random() * 46, z + (random() - .5) * 60, { kind: ['ball', 'ring', 'willow', 'crackle'][i % 4], size: 30 + random() * 24, color: COLOURS[i % 5], second: COLOURS[(i + 2) % 5] }))
    save(); refresh()
  }
  /** The camera circles the site slowly and climbs with the building. */
  function aim(dt) {
    const p = plot(watch.id), plan = built(p); watch.angle += dt * .05
    const grown = smoothstep(0, 1, p.progress), high = plan.height, far = Math.max(62, high * lerp(.62, 1.42, grown)), up = high * lerp(.3, .5, grown)
    shot.eye.set(p.x + Math.sin(watch.angle) * far, p.y + up + 16, p.z - Math.cos(watch.angle) * far); shot.eye.y = Math.max(shot.eye.y, map.heightAt(shot.eye.x, shot.eye.z) + 5); shot.aim.set(p.x, p.y + high * lerp(.12, .5, grown), p.z)
  }
  count()
  return {
    order, offer, look, tearDown, event, count,
    /** Another design for this plot. */
    again(id) { delete seeds[id]; return offer(id) },
    skip() { if (!watch.id) return false; watch.id = null; return true },
    update(dt) { if (!watch.id) return; if (!plot(watch.id).built) { watch.id = null; return } watch.t += dt; if (plot(watch.id).progress >= 1 && (watch.after += dt) > STAY) { watch.id = null; refresh(); return } aim(dt) },
    get shot() { return watch.id ? shot : null }, get site() { return watch.id ? plot(watch.id) : null },
    hud: () => ({ watching: !!watch.id, rent: country.state.rent, busy: towers.plots.some(p => p.built && p.progress < 1), plots: towers.plots.map(p => ({ id: p.id, name: p.name, built: built(p), progress: p.progress })) }),
  }
}
