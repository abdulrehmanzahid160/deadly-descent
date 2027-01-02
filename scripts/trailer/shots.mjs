// The shots of the trailer. ready: sets the scene inside the page. view: where the camera is at t seconds. each: what the player does in every picture.
// Everything runs inside the page (d: the game's parts, f: film.mjs helpers, t: play-tools.mjs), so the functions may not use anything from this file.
export const SHOTS = {
  boss: { seconds: 2.2,
    ready() { const d = window.__open.debug, t = window.__t; d.state.hours = 17.6; d.standAt(-764, 693, Math.PI); d.rig.snap(Math.PI); t.skip(9) },
    view(t, d, f) { const w = d.walker, k = 1 - (1 - Math.min(1, t / 2.4)) ** 2.6; return { eye: f.by(w, .5 - k * .4, 1.5 - k * .6, 2.1 + k * 10.4, f.e), aim: f.by(w, 0, 1.55 + k * .25, 0, f.a), fov: 42 } } },
  mansion: { seconds: 1.7,
    ready() { const d = window.__open.debug; d.state.hours = 18.6; window.__t.skip(1) },
    view(t, d, f) { const a = -.55 + t * .17, r = 128 - t * 9; f.e.set(-745 + Math.sin(a) * r, 106 + 52 - t * 5, 712 - Math.cos(a) * r); f.a.set(-745, 106 + 4, 722); return { eye: f.e, aim: f.a, fov: 58 } } },
  car: { seconds: 1.7,
    ready() { const d = window.__open.debug, t = window.__t; d.state.hours = 17.9; t.sit('ferrari'); t.onRoad('ferrari', 'highway', 5200, 1, 130); t.skip(4, () => t.steer(150)) },
    each() { window.__t.steer(170) },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -3.3 + t * .5, .75, 8.6 - t * 1.2, f.e), aim: f.by(b, 0, .75, 0, f.a), fov: 50, roll: .05 } } },
  security: { seconds: 1.7,
    ready() { const d = window.__open.debug; d.state.hours = 17.4; d.standAt(-800, 640, 0); window.__t.skip(4) },
    view(t, d, f) { const y = d.map.heightAt(-780.6, 648.4); f.e.set(-785.6 + t * .5, y + 1.15, 646.2); f.a.set(-777, y + 1.12, 649.5); return { eye: f.e, aim: f.a, fov: 50 } } },
  // The launchers from close by: two rockets leave their tubes.
  interceptors: { seconds: 1.2,
    async ready() {
      const d = window.__open.debug, t = window.__t, s = d.government.surprise, { BATTERIES } = await import('/src/open/core/mapData.js'); d.state.hours = 17.9; d.standAt(-720, 690, Math.PI / 2); t.skip(1)
      s.begin(null, BATTERIES.find(k => k.id === 'home')); s.state.tracks = [0].map((start, i) => ({ id: 901 + i * 3, worth: 1, start, flight: 11, u: 0, status: 'waiting', shot: 0, ended: 0 })); t.skip(12, () => s.state.tracks[0].u < .492)
    },
    view(t, d, f) { const y = d.map.heightAt(-672, 702), k = Math.min(1, t / 1.1); f.e.set(-688 + t, y + 1.3, 713); f.a.set(-669 + 6 * k, y + 7.5 + 19 * k * k, 700); return { eye: f.e, aim: f.a, fov: 62 } } },
  // The fight from far away: the missiles burst over the house.
  intercept: { seconds: 1.3,
    async ready() {
      const d = window.__open.debug, t = window.__t, s = d.government.surprise, { BATTERIES } = await import('/src/open/core/mapData.js'); d.state.hours = 18.9; d.standAt(-800, 700, Math.PI / 2); t.skip(1)
      s.begin(null, BATTERIES.find(k => k.id === 'home')); s.state.tracks = [0, .4, .65, .9].map((start, i) => ({ id: 901 + i * 3, worth: 1, start, flight: 11, u: 0, status: 'waiting', shot: 0, ended: 0 })); t.skip(12, () => s.state.tracks[0].status !== 'locked'); t.skip(1.2)
    },
    view(t, d, f) { const y = d.map.heightAt(-760, 700); f.e.set(-975 + t * 8, y + 30, 610); f.a.set(-690, y + 50 + t * 4, 738); return { eye: f.e, aim: f.a, fov: 46 } } },
  motorcade: { seconds: 1.7,
    ready() { const d = window.__open.debug, t = window.__t, limo = d.vehicles.find(v => v.item?.id === 'limo'); d.state.hours = 17.6; t.sit(limo.id); t.onRoad(limo.id, 'highway', 2400, 1, 40); d.setEscort(true); t.skip(1); d.autoDrive('capital'); t.skip(22); const b = d.player.body; window.__f.info = d.escort.units.map(u => [u.police ? 'P' : 'S', ...[(u.x - b.x) * Math.sin(b.heading) - (u.z - b.z) * Math.cos(b.heading), (u.x - b.x) * Math.cos(b.heading) + (u.z - b.z) * Math.sin(b.heading)].map(Math.round)]) },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -9 + t * 1.5, 5.5 - t, 62 - t * 5, f.e), aim: f.by(b, 0, 1.2, 4, f.a), fov: 24 } } },
  stateone: { seconds: 1.7,
    async ready() { const d = window.__open.debug, t = window.__t, f = window.__f; d.state.hours = 18.1; t.sit('state-airliner-0'); f.fly('state-airliner-0', -600, 420, 1000, .3, 120); t.skip(.3); d.setEscort(true); await new Promise(r => setTimeout(r, 2500)); t.skip(16, () => { const b = d.player.body; b.y += (420 - b.y) * .02; b.vy *= .9 }); f.info = { jets: d.wingmen.state.count } },
    each() { const b = window.__open.debug.player.body; b.vy *= .9 },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, 24 - t * 7, 2 + t * 1.5, 48 - t * 6, f.e), aim: f.by(b, -2, 2.5, -3, f.a), fov: 52 } } },
  cabin: { seconds: 1.2,
    ready() { const d = window.__open.debug, t = window.__t, v = d.vehicles.find(k => k.id === 'state-airliner-0'), b = v.body, c = Math.cos(b.heading), s = Math.sin(b.heading); d.state.hours = 15; d.standAt(b.x + c * v.door.x - s * v.door.z, b.z + s * v.door.x + c * v.door.z, 0); t.skip(.3); d.government.use(); t.skip(4); d.walker.place(-220 + .1, -1774 - 3.4, 0, d.walker.y + .1); t.skip(.5); window.__f.floor = d.walker.y },
    view(t, d, f) { f.e.set(-220 + .5, f.floor + 1.5, -1774 + 3.6 - t * 1.6); f.a.set(-220 - .1, f.floor + 1.3, -1774 - 8); return { eye: f.e, aim: f.a, fov: 68, near: .05 } } },
  capital: { seconds: 1.7,
    ready() { const d = window.__open.debug; window.__open.setWeather('snow'); d.standAt(-220, -1735, 0); window.__t.skip(45); d.state.hours = 19.9 },
    view(t, d, f) { f.e.set(-196 - t * 5, 236 + 3.2 + t * 1.5, -1712 - t * 7); f.a.set(-219, 236 + 17, -1768); return { eye: f.e, aim: f.a, fov: 66 } } },
  beach: { seconds: 1.2,
    ready() { const d = window.__open.debug; d.state.hours = 17.6; d.standAt(-1120, 1690, 0, 42); window.__t.skip(3) },
    view(t, d, f) { f.e.set(-1078 - t * 9, 34 + 9 - t, 1790 - t * 11); f.a.set(-1117, 48, 1712); return { eye: f.e, aim: f.a, fov: 60 } } },
  boat: { seconds: 1.2,
    ready() { const d = window.__open.debug, t = window.__t; d.state.hours = 17; t.sit('boat-villa'); const b = d.player.body; b.place(-1180, 1990, .15); t.keys({ forward: true, shift: true }); t.skip(5) },
    each(t) { window.__t.keys({ forward: true, shift: true, left: t > .2 && t < .9 }) },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, 4.6 - t * 2, 3.1, -8.5, f.e), aim: f.by(b, 0, 1, 6, f.a), fov: 62 } } },
  rescue: { seconds: 1.2,
    ready() { const g = window.__open, d = g.debug, t = window.__t, f = window.__f; d.state.hours = 17.5; g.startMission('boat'); const p = d.missions.hud().target, y = d.map.lake.y; f.spot = { x: p.x, z: p.z, y }; t.sit('heli-home'); const b = d.player.body; f.hang = k => { Object.assign(b, { x: p.x + 1, z: p.z + 1, y: y + k, vx: 0, vy: 0, vz: 0, pitch: -.05, roll: .05, onGround: false, engine: 1, heading: 2.3 }) }; t.skip(3, () => { f.hang(14) }) },
    each(t) { window.__f.hang(13 - t * 2) },
    view(t, d, f) { const s = f.spot; f.e.set(s.x - 10 + t * 1.5, s.y + 2.2, s.z + 17); f.a.set(s.x + .5, s.y + 6.5, s.z); return { eye: f.e, aim: f.a, fov: 58 } } },
  warroom: { seconds: 2.2,
    ready() { const d = window.__open.debug, t = window.__t, g = d.government; d.state.hours = 18; d.standAt(-220, -1757.6, 0); t.skip(.3); g.use(); t.skip(4); g.go('bunker', true); t.skip(7); d.walker.place(-220, -1774 + 4.4, 0, 110.5); d.rig.snap(0); t.skip(.5); g.defence.begin(false, 6); t.skip(7.5); window.__f.floor = d.walker.y },
    view(t, d, f) { f.e.set(-220 + .9 - t * .3, f.floor + 1.5, -1774 + 8.6 - t * .7); f.a.set(-220, f.floor + 2.0, -1774 - 8.7); return { eye: f.e, aim: f.a, fov: 62 } } },
  launch: { seconds: 2.3,
    ready() { const d = window.__open.debug, t = window.__t, g = d.government; d.state.hours = 17.2; d.standAt(-220, -1757.6, 0); t.skip(.3); g.use(); t.skip(4); g.go('bunker', true); t.skip(7); window.__f.ok = window.__open.government.launch(['ice-range', 'dry-sea', 'korvath-north', 'korvath-missile', 'korvath-port'], 'large', g.code()); t.skip(20, () => !(g.strike.state.phase === 'lift' && g.strike.state.t > 4.1)) },
    view(t, d, f) { const y = d.map.pads.silo.y, k = Math.min(1, t / 2.5); f.e.set(-752 + 37, y + 2.4, -1723 + 45); f.a.set(-752, y + 12 + 55 * k * k, -1723); return { eye: f.e, aim: f.a, fov: 66, roll: Math.sin(t * 47) * .004 } } },
  ultra: { seconds: 2.4,
    ready() { const g = window.__open, d = g.debug, t = window.__t; g.setThreat('ultra'); d.state.hours = 18.95; d.standAt(-724, 688, Math.PI / 2); d.rig.snap(Math.PI / 2); t.skip(13); window.__f.sent = 0 },
    each(t) { const f = window.__f; if (t > .3 + f.sent * 2.2 && f.sent < 3) { f.sent++; window.__open.salvo() } },
    view(t, d, f) { const w = d.walker; f.by(w, .9, .7, -4.2, f.e); f.by(w, .2, 4.9, 6, f.a); return { eye: f.e, aim: f.a, fov: 76 } } },
  dogfight: { seconds: 3,
    async ready() {
      const g = window.__open, d = g.debug, t = window.__t, f = window.__f; g.setThreat('ultra'); d.state.hours = 17.9; t.sit('fighter'); f.fly('fighter', -300, 560, 500, .6, 95); const b = d.player.body, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
      f.chase = () => { const e = d.combat.enemies().sort((p, q) => p.far - q.far)[0]; if (!e) { t.keys({}); return } const turn = wrap(Math.atan2(e.x - b.x, -(e.z - b.z)) - b.heading), up = Math.atan2(e.y - b.y, Math.hypot(e.x - b.x, e.z - b.z)); t.keys({ arrowRight: turn > .06, arrowLeft: turn < -.06, arrowDown: up > .05, arrowUp: up < -.05 }) }
      t.skip(1); g.airBattle('begin'); await new Promise(r => setTimeout(r, 3500)); t.skip(60, () => { f.chase(); const s = d.combat.state; return !(s.on && s.lock >= 1 && s.target.far < 620) }); f.info = { lock: d.combat.state.lock, far: Math.round(d.combat.state.target?.far || 0), down: d.combat.state.down }; f.shot = false
    },
    each(t) { const f = window.__f; f.chase(); if (t > .3 && !f.shot) { f.shot = true; window.__open.airBattle('fire') } },
    view(t, d, f) { const b = d.player.body, e = d.combat.state.target, k = 1 - Math.exp(-t * 2); f.by(b, 2.6, 3.4, -15.5, f.e); f.by(b, 0, 2, 60, f.a); if (e) { const n = Math.hypot(e.x - f.e.x, e.y - f.e.y, e.z - f.e.z); f.u.set(f.e.x + (e.x - f.e.x) / n * 75, f.e.y + (e.y - f.e.y) / n * 75, f.e.z + (e.z - f.e.z) / n * 75); f.look = f.look && t > .05 ? f.look.lerp(f.u, .12) : f.u.clone(); f.a.lerp(f.look, .6) } return { eye: f.e, aim: f.a, fov: 62, roll: (b.roll || 0) * -.3 } } },
  formation: { seconds: 1.2,
    async ready() { const d = window.__open.debug, t = window.__t, f = window.__f; d.state.hours = 18.1; t.sit('state-airliner-0'); f.fly('state-airliner-0', -594, 420, 1290, .15, 120); t.skip(.3); d.setEscort(true); await new Promise(r => setTimeout(r, 2500)); t.skip(16, () => { const b = d.player.body; b.y += (420 - b.y) * .02; b.vy *= .9 }); f.info = { jets: d.wingmen.state.count } },
    each() { const b = window.__open.debug.player.body; b.vy *= .9 },
    view(t, d, f) { const b = d.player.body; f.by(b, 1, 0, 0, f.u); f.u.x -= b.x; f.u.y = 0; f.u.z -= b.z; return { eye: f.by(b, -22, 92 - t * 4, -10 + t * 9, f.e), aim: f.by(b, 2, 0, 1 + t * 4, f.a), up: f.u, fov: 66 } } },
  missile: { seconds: 4,
    async ready() {
      const g = window.__open, d = g.debug, t = window.__t, f = window.__f; g.setThreat('ultra'); d.state.hours = 17.9; t.sit('fighter'); f.fly('fighter', -300, 560, 500, .6, 95); const b = d.player.body, wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
      f.chase = () => { const e = d.combat.enemies().sort((p, q) => p.far - q.far)[0]; if (!e) { t.keys({}); return } const turn = wrap(Math.atan2(e.x - b.x, -(e.z - b.z)) - b.heading), up = Math.atan2(e.y - b.y, Math.hypot(e.x - b.x, e.z - b.z)); t.keys({ arrowRight: turn > .06, arrowLeft: turn < -.06, arrowDown: up > .05, arrowUp: up < -.05 }) }
      t.skip(1); g.airBattle('begin'); await new Promise(r => setTimeout(r, 3500)); t.skip(60, () => { f.chase(); const s = d.combat.state; return !(s.on && s.lock >= 1 && s.target.far < 620) }); f.info = { lock: d.combat.state.lock, far: Math.round(d.combat.state.target?.far || 0), down: d.combat.state.down }; f.shot = false
    },
    each(t) { const f = window.__f; f.chase(); if (t > .03 && !f.shot) { f.shot = true; window.__open.airBattle('fire') } },
    view(t, d, f) {
      const b = d.player.body, m = f.mine && d.combat.state.missiles.includes(f.mine) ? f.mine : t < .3 ? f.mine = d.combat.state.missiles.find(k => k.own) : null
      if (m) { const e = m.target, n = Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z) || 1, k = Math.min(1, t / .5), far = 5 + 6 * k; f.e.set(m.x - (e.x - m.x) / n * far + 1.2, m.y - (e.y - m.y) / n * far + 1.5, m.z - (e.z - m.z) / n * far); f.a.set(e.x, e.y, e.z); f.hit = e } else if (!f.hit) { f.by(b, 2, 3, -15, f.e); f.by(b, 0, 2, 60, f.a) }
      return { eye: f.e, aim: f.a, fov: 58 } } },
  // ---- The second video: the motorcade at night in the rain, with the helicopter above it ----
  arrive: { seconds: 2.6,
    async ready() {
      const d = window.__open.debug, f = window.__f; await f.convoy(330); f.air = [1.5, 15, 2]; for (let i = 0; i < 15; i++) { f.hover(); d.simulate(1 / 30) }
      const b = d.player.body, lead = Math.max(b.x, ...d.escort.units.map(u => u.x)), at = d.map.nearestRoad(lead + 30, b.z, 60), p = d.map.roadPose(at.road, at.s, 0); f.spot = { x: p.x, y: p.y, z: p.z, h: p.heading }; f.info = { me: [b.x, b.z], lead, spot: [p.x, p.z], speed: b.speed, heli: d.overwatch.state.here, units: d.escort.units.map(u => [Math.round(u.x - b.x), Math.round(u.z - b.z)]) }
    },
    each() { window.__f.hover() }, slow() { return .74 },
    view(t, d, f) { const s = f.spot; f.e.set(s.x + t * .8, s.y + .55 + t * .1, s.z - .2); f.a.set(s.x - 30, s.y + 4.6, s.z + .2); f.shine(s.x - 52 + t * 9, s.z + 3 - t * 2); return { eye: f.e, aim: f.a, fov: 60 } } },
  follow: { seconds: 2.4,
    async ready() { const d = window.__open.debug, f = window.__f; await f.convoy(400); f.air = [.8, 20, -17]; f.turn = .1; for (let i = 0; i < 15; i++) { f.hover(); d.simulate(1 / 30) } },
    each() { window.__f.hover() },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, 4.4 - t * 1.6, 25.5 - t * .6, -35 + t * 2, f.e), aim: f.by(b, .6, 5, 18, f.a), fov: 66, roll: -.03 } } },
  beside: { seconds: 1.8,
    async ready() { await window.__f.convoy(440, 19.5) },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -2.9, .6, 8.4 - t * 2.4, f.e), aim: f.by(b, .2, 1.15, -1 - t * 1.2, f.a), fov: 62 } } },
  // Straight down on the cars, with the blue light running over the wet road.
  above: { seconds: 1.5,
    async ready() { await window.__f.convoy(450) },
    view(t, d, f) { const b = d.player.body; f.by(b, .35, 0, 1, f.u); f.u.x -= b.x; f.u.y = 0; f.u.z -= b.z; return { eye: f.by(b, 1, 27 - t * 3, 9 + t * 5, f.e), aim: f.by(b, 1, 0, 11 + t * 5, f.a), up: f.u, fov: 74 } } },
  tankroll: { seconds: 1.6,
    ready() { const d = window.__open.debug, t = window.__t, f = window.__f; d.state.hours = 8.3; t.sit('tank'); const b = d.player.body; b.place(-520, 786, Math.PI / 2 + .1, 6); b.aim.yaw = Math.PI / 2 + .1; b.aim.pitch = .03; t.skip(.6, () => t.keys({ forward: true })); f.info = [b.x, b.z, b.speed] },
    each(t) { const b = window.__open.debug.player.body; window.__t.keys({ forward: true }); b.aim.yaw = b.heading - .16 - t * .22; b.aim.pitch = .05 },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -2.9 - t * .5, .75, 9.6 - t * .7, f.e), aim: f.by(b, .2, 1.95, 0, f.a), fov: 52, roll: .03 } } },
  // Fires at the brick wall. Time slows down when the shell is there.
  tankfire: { seconds: 1,
    ready() { const d = window.__open.debug, t = window.__t, f = window.__f; d.state.hours = 8.3; t.sit('tank'); const b = d.player.body; b.place(-506, 782, Math.PI / 2); t.skip(1.2, () => { b.aim.yaw = Math.PI / 2; b.aim.pitch = .035; return true }); f.shot = false },
    each(t) { const f = window.__f; if (t > .22 && !f.shot) { f.shot = true; window.__open.debug.fireGun() } }, slow(t) { return t > .2 && t < .6 ? .4 : 1 },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -7.5, 1.7, 13, f.e), aim: f.by(b, -.4, 2.5, 5, f.a), fov: 62 } } },
  smash: { seconds: 1.4,
    ready() {
      const d = window.__open.debug, t = window.__t, f = window.__f; d.state.hours = 8.3; t.sit('tank'); const b = d.player.body, bricks = d.arms.fracture.pieces.filter(k => k.kind === 'brick'), near = [...bricks].sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0], group = bricks.filter(k => Math.hypot(k.x - near.x, k.z - near.z) < 7)
      const w = f.wall = { x: group.reduce((s, k) => s + k.x, 0) / group.length, z: group.reduce((s, k) => s + k.z, 0) / group.length, y: d.map.heightAt(near.x, near.z) }; b.place(w.x - 9, w.z, Math.PI / 2, 15); b.aim.yaw = Math.PI / 2; b.aim.pitch = .12
    },
    each() { window.__t.keys({ forward: true }) }, slow(t) { return t > .15 && t < .95 ? .42 : 1 },
    view(t, d, f) { const w = f.wall; f.e.set(w.x + 9.4, w.y + .9, w.z + 3.6); f.a.set(w.x - 1, w.y + 1.8, w.z); return { eye: f.e, aim: f.a, fov: 64 } } },
  // Forty seconds of building and a whole evening in less than three.
  tower: { seconds: 2.8,
    ready() { const d = window.__open.debug, f = window.__f; d.standAt(470, 60, 0); window.__t.skip(3); d.state.hours = 18.2; if (d.towers.plots[0].built) d.towers.tearDown('north-gate'); d.towers.order('north-gate', { seed: 77, style: 'needle' }); f.info = d.towers.preview('north-gate', 77, 'needle') },
    each(t, dt) { const d = window.__open.debug; d.state.hours = 18.2 + Math.min(1, t / 2.5) * 1.95; d.towers.update(dt * 16.2, d.player, d.camera) },
    view(t, d, f) { const p = d.towers.plots[0], a = 2.55 + t * .16, k = Math.min(1, t / 2.5), r = 92 + k * 62; f.e.set(p.x + Math.sin(a) * r, p.y + 13 + k * 26, p.z - Math.cos(a) * r); f.a.set(p.x, p.y + 22 + k * 74, p.z); return { eye: f.e, aim: f.a, fov: 66 } } },
  race: { seconds: 1.3,
    ready() { const d = window.__open.debug, t = window.__t; window.__f.rain(18.35, 'clear'); t.sit('ferrari'); t.onRoad('ferrari', 'highway', 5200, 1, 230); t.skip(3, () => t.steer(240)) },
    each() { window.__t.steer(260) },
    view(t, d, f) { const b = d.player.body; return { eye: f.by(b, -2.5 + t * .5, .5, 6.2 - t * 1.4, f.e), aim: f.by(b, .2, .85, -2, f.a), fov: 64, roll: .08 } } },
}
