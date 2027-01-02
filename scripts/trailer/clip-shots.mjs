// The shots of the ten short clips: longer versions of the shots of the two videos, and some new ones. See shots.mjs for how a shot works.
import { SHOTS as S } from './shots.mjs'
const fighter = S.dogfight.ready
/** The motorcade at sunset on a road that is still wet. */
const evening = until => `(async () => { const f = window.__f; await f.convoy(${until}, 18.35); f.rain(18.35, 'clear') })()`
export const SHOTS = {
  // ---- 1: the tank
  'tank-roll': { ...S.tankroll, seconds: 2.2 },
  'tank-fire': { ...S.tankfire, seconds: 1.5, slow(t) { return t > .2 && t < 1.1 ? .4 : 1 } },
  'tank-smash': { ...S.smash, seconds: 2.5, slow(t) { return t > .15 && t < 2 ? .36 : 1 } },
  // The gun turns to whoever is watching.
  'tank-look': { seconds: 2.9,
    ready() { const d = window.__open.debug, t = window.__t; d.state.hours = 8.3; t.sit('tank'); const b = d.player.body; b.place(-520, 786, Math.PI / 2 + .1, 0); b.aim.yaw = b.heading - 1.1; b.aim.pitch = .03; t.skip(.5) },
    each(t) { const b = window.__open.debug.player.body, k = Math.min(1, t / 1.5), e = k * k * (3 - 2 * k); b.aim.yaw = b.heading - 1.1 + e * 1.37; b.aim.pitch = .03 - e * .035 },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, 2.7, 1.15, 10.2 - t * .35, f.e), aim: f.by(b, .2, 2.15, 0, f.a), fov: 50, roll: -.02 } } },
  // ---- 2: the motorcade
  'cars-above': { ...S.above, seconds: 2.2, ready: evening(430), view(t, d, f) { const b = d.player.body; f.by(b, .35, 0, 1, f.u); f.u.x -= b.x; f.u.y = 0; f.u.z -= b.z; return { eye: f.by(b, 1, 30 - t * 3, 6 + t * 5, f.e), aim: f.by(b, 1, 0, 8 + t * 5, f.a), up: f.u, fov: 74 } } },
  'cars-front': { ...S.motorcade, seconds: 2.5 },
  'cars-beside': { ...S.beside, seconds: 1.7, ready: evening(440) },
  'cars-follow': { seconds: 3.4,
    async ready() { const d = window.__open.debug, f = window.__f; await f.convoy(330, 18.35); f.rain(18.35, 'clear'); f.air = [.8, 20, -17]; f.turn = .1; for (let i = 0; i < 15; i++) { f.hover(); d.simulate(1 / 30) } },
    each() { window.__f.hover() },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, 4.4 - t * 1.3, 25.5 - t * .5, -35 + t * 1.6, f.e), aim: f.by(b, .6, 11.5, 18, f.a), fov: 66, roll: -.03 } } },
  // ---- 3: the jet fight
  'jet-chase': { ...S.dogfight, seconds: 3 },
  'jet-missile': { ...S.missile, seconds: 3.6 },
  'jet-beside': { seconds: 2.7,
    async ready() { const d = window.__open.debug, t = window.__t, f = window.__f; d.state.hours = 18.35; t.sit('fighter'); f.fly('fighter', -900, 330, 1500, .5, 150); t.skip(1.2, () => t.keys({ arrowRight: false })) },
    each(t) { const b = window.__open.debug.player.body; b.vy *= .9; window.__t.keys({ arrowLeft: t > .7 && t < 1.5 }) },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -18.5 + t * .8, 3.8 - t * .5, 15 - t * 3.6, f.e), aim: f.by(b, 0, .4, .4, f.a), fov: 62 } } },
  // ---- 4: the tower: one long picture
  'tower-grow': { seconds: 7.6, ready: S.tower.ready,
    each(t, dt) { const d = window.__open.debug; d.state.hours = 18 + Math.min(1, t / 5) * 2.2; d.towers.update(dt * 8.4, d.player, d.camera) },
    view(t, d, f) { const p = d.towers.plots[0], a = 2.45 + t * .085, k = Math.min(1, t / 5.2), r = 88 + k * 78; f.e.set(p.x + Math.sin(a) * r, p.y + 10 + k * 26, p.z - Math.cos(a) * r); f.a.set(p.x, p.y + 20 + k * 76, p.z); return { eye: f.e, aim: f.a, fov: 68 } } },
  // ---- 5: the missiles over the house
  'sky-launch': { ...S.interceptors, seconds: 1.9 },
  'sky-burst': { ...S.intercept, seconds: 5,
    async ready() {
      const d = window.__open.debug, t = window.__t, s = d.government.surprise, { BATTERIES } = await import('/src/open/core/mapData.js'); d.state.hours = 19.2; d.standAt(-800, 700, Math.PI / 2); t.skip(1)
      s.begin(null, BATTERIES.find(k => k.id === 'home')); s.state.tracks = [0, .4, .7, 1.2, 1.7, 2.1, 2.5, 3, 3.3, 3.5].map((start, i) => ({ id: 901 + i * 3, worth: 1, start, flight: 11, u: 0, status: 'waiting', shot: 0, ended: 0 })); t.skip(12, () => s.state.tracks[0].status !== 'locked'); t.skip(.9)
    },
    view(t, d, f) { const y = d.map.heightAt(-760, 700); f.e.set(-975 + t * 6, y + 30, 610); f.a.set(-690, y + 50 + t * 2, 738); return { eye: f.e, aim: f.a, fov: 50 } } },
  // ---- 6: the bunker
  'red-room': { ...S.warroom, seconds: 2.3 },
  'red-launch': { ...S.launch, seconds: 3.3 },
  'red-far': { seconds: 3,
    ready() { const d = window.__open.debug, t = window.__t, g = d.government; d.state.hours = 18.5; d.standAt(-220, -1757.6, 0); t.skip(.3); g.use(); t.skip(4); g.go('bunker', true); t.skip(7); window.__open.government.launch(['ice-range', 'dry-sea', 'korvath-north', 'korvath-missile', 'korvath-port'], 'large', g.code()); t.skip(20, () => !(g.strike.state.phase === 'lift' && g.strike.state.t > 4.6)) },
    view(t, d, f) { const y = d.map.pads.silo.y; f.e.set(-752 + 150, y + 26, -1723 + 190 - t * 4); f.a.set(-752 + 10, y + 78 + t * 3, -1723); return { eye: f.e, aim: f.a, fov: 70 } } },
  // ---- 7: the presidential plane
  'plane-side': { ...S.stateone, seconds: 2.3 },
  'plane-cabin': { ...S.cabin, seconds: 1.9 },
  'plane-top': { ...S.formation, seconds: 3.2, view(t, d, f) { const b = d.player.body; f.by(b, 1, 0, 0, f.u); f.u.x -= b.x; f.u.y = 0; f.u.z -= b.z; return { eye: f.by(b, -22, 92 - t * 3, -10 + t * 5, f.e), aim: f.by(b, 2, 0, 1 + t * 2.4, f.a), up: f.u, fov: 66 } } },
  // ---- 8: the fast car
  'car-front': { ...S.car, seconds: 2.1 },
  'car-low': { ...S.race, seconds: 1.8, view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -2.5 + t * .3, .5, 6.4 - t * 1.1, f.e), aim: f.by(b, .2, .85, -2, f.a), fov: 64, roll: .08 } } },
  'car-back': { seconds: 3.6, ready: S.race.ready, each() { window.__open.debug.police.reset(); window.__t.steer(265) },
    view(t, d, f) { const b = d.player.body, k = Math.min(1, t / 3); return { eye: f.by(b, .9 - k * 1.5, 1.05 + k * .6, -5.4 - k * 1.2, f.e), aim: f.by(b, .2, .95, 12, f.a), fov: 72 + k * 8, roll: -.02 } } },
  // ---- 9: the jump
  'jump-fall': { seconds: 2.3,
    ready() { const d = window.__open.debug, t = window.__t, x = -520, z = 420, y = d.map.heightAt(x, z); d.state.hours = 17.4; d.walker.place(x, z, .6); d.chute.start({ x, y: y + 760, z, vx: 8, vy: -20, vz: -12, heading: .6 }); t.skip(2.4) },
    view(t, d, f) { const w = d.walker; return { eye: f.by(w, 1.5 - t * .5, 2.5 + t * .3, -3.3 + t * .5, f.e), aim: f.by(w, 0, -.2, 1.1, f.a), fov: 66, roll: .06 - t * .05 } } },
  'jump-open': { seconds: 2.3,
    ready() { const d = window.__open.debug, t = window.__t, x = -520, z = 420, y = d.map.heightAt(x, z); d.state.hours = 17.4; d.walker.place(x, z, .6); d.chute.start({ x, y: y + 420, z, vx: 8, vy: -40, vz: -12, heading: .6 }); t.skip(1.4); window.__f.opened = false },
    each(t) { const f = window.__f; if (t > .25 && !f.opened) { f.opened = true; window.__open.debug.chute.open() } },
    view(t, d, f) { const w = d.walker, k = Math.min(1, t / 1.6), e = k * k * (3 - 2 * k); return { eye: f.by(w, 3.4 + e * 3, .6 - e * .6, 5.5 + e * 9, f.e), aim: f.by(w, 0, 1 + e * 3, 0, f.a), fov: 62 } } },
  // The helicopter comes down beside whoever has just landed.
  'jump-ride': { seconds: 3.4,
    async ready() {
      const d = window.__open.debug, t = window.__t, x = -1250, z = -700, y = d.map.heightAt(x, z), f = window.__f, w = d.walker; d.state.hours = 17.9; w.place(x, z, .6); d.chute.start({ x, y: y + 130, z, vx: 0, vy: -20, vz: 0, heading: .6 }); t.skip(1); d.chute.open(); t.skip(60, () => d.chute.state.on); await new Promise(r => setTimeout(r, 1500)); t.skip(2)
      const s = d.pickup.state, high = () => s.vehicle ? s.vehicle.body.y - d.map.heightAt(s.vehicle.body.x, s.vehicle.body.z) : 99; t.skip(70, () => !(s.phase === 'landing' && high() < 15)); const v = s.vehicle?.body; f.h = Math.atan2(v.x - w.x, w.z - v.z); w.heading = f.h; f.info = { kind: s.kind, phase: s.phase, high: high(), far: Math.hypot(v.x - w.x, v.z - w.z), vy: v.vy }
    },
    each() { const f = window.__f; window.__open.debug.walker.heading = f.h },
    view(t, d, f) { const w = d.walker, v = d.pickup.state.vehicle.body, s = Math.sin(f.h), c = Math.cos(f.h), y = w.y + 1 + (v.y - w.y) * .55; f.hit ??= y; f.hit += (y - f.hit) * .06; f.e.set(w.x - s * (5.4 - t * .25) + c * 1.3, w.y + 1.1, w.z + c * (5.4 - t * .25) + s * 1.3); f.a.set(v.x, f.hit, v.z); return { eye: f.e, aim: f.a, fov: 62 } } },
  // ---- 10: home
  'home-fly': { ...S.mansion, seconds: 2.5 },
  'home-boss': { ...S.boss, seconds: 2.1 },
  'home-beach': { ...S.beach, seconds: 1.8 },
  'home-boat': { ...S.boat, seconds: 2.9, each(t) { window.__t.keys({ forward: true, shift: true, left: t > .3 && t < 1.3, right: t > 1.9 && t < 2.5 }) }, view(t, d, f) { const b = d.player.body; return { eye: f.by(b, 4.6 - t * 1.2, 3.1, -8.5, f.e), aim: f.by(b, 0, 1, 6, f.a), fov: 62 } } },
}
