import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Scene } from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AIRPORT, BATTERIES, CAPITAL, CITY_GARAGES, HOME_AIRFIELD, HOUSE, STATE_GARAGE, STATE_ONE, TOWERS } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { LAUNCHER_MUZZLE } from '../src/open/buildings/battery.js'
import { GUN_MUZZLE } from '../src/open/buildings/security.js'
import { extendGround } from '../src/open/buildings/ground.js'
import { planAirports } from '../src/open/airports/plan.js'
import { buildHomeAirfield } from '../src/open/airports/home-airfield.js'
import { createGuards } from '../src/open/traffic/guards.js'
import { createSkyFight } from '../src/open/government/events.js'
import { gunsOf, launchPoints, SITES } from '../src/open/government/security-sites.js'
import { createSecurity, planPosts, walk } from '../src/open/government/security.js'

/** The whole world, and which solids belong to the security. */
const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders }), air = planAirports({ map, colliders, home: buildHomeAirfield })
extendGround(map, plan.ground.surfaceAt); extendGround(map, air.ground.surfaceAt)
const mine = new Set(planBuildings({ map: createWorldMap(), colliders: createColliders(), only: ['security'] }).owned.map(s => `${s.kind} ${s.x.toFixed(2)} ${s.z.toFixed(2)} ${s.tag}`)), own = s => mine.has(`${s.kind} ${s.x.toFixed(2)} ${s.z.toFixed(2)} ${s.tag}`)
const out = {}, touching = (x, z, r, only = own) => { const y = map.heightAt(x, z), found = []; colliders.query(x, z, r, s => { if (only(s) && s.minY < y + 6 && s.maxY > y + .1 && colliders.circleHit(s, x, z, r, out)) found.push(`${s.tag} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`) }); return found }
const none = (list, name) => assert.deepEqual([...new Set(list)], [], name)

test('every solid of the security stands alone, on level ground', () => {
  const bad = []
  for (const s of plan.owned.filter(own)) {
    const r = s.kind === 'circle' ? s.r : Math.min(s.hx, s.hz), l = s.kind === 'circle' ? 0 : Math.max(s.hx, s.hz) - r, turn = s.kind === 'circle' ? 0 : s.heading + (s.hx > s.hz ? Math.PI / 2 : 0)
    for (let k = -1; k <= 1; k += .25) { const x = s.x + Math.sin(turn) * l * k, z = s.z - Math.cos(turn) * l * k; for (const hit of touching(x, z, r, o => !own(o))) bad.push(`${s.tag} ${s.x.toFixed(1)}, ${s.z.toFixed(1)} in ${hit}`) }
    if (Math.abs(map.heightAt(s.x, s.z) - map.heightAt(s.x + r, s.z)) > .5) bad.push(`steep at ${s.x}, ${s.z}`)
  }
  none(bad)
})
test('roads, pavements, runways, taxiways, pads and stands stay free', () => {
  const bad = [], p = {}
  for (const road of map.roads) for (let s = 0; s < road.length; s += 2) for (const k of [-1, -.5, 0, .5, 1]) { map.roadPose(road, s, k * (road.halfWidth - .9), p); bad.push(...touching(p.x, p.z, 1).map(hit => `${road.id}: ${hit}`)) }
  for (const loop of plan.sidewalks) loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); for (let k = 0; k < n; k++) bad.push(...touching(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, .6).map(hit => `pavement: ${hit}`)) })
  for (const area of map.areas) if (!/^(battery|silo-yard|forecourt|capital-plaza)/.test(area.id)) for (let x = -area.hx; x <= area.hx; x += 2) for (let z = -area.hz; z <= area.hz; z += 2) bad.push(...touching(area.x + x, area.z + z, .5).map(hit => `${area.id}: ${hit}`))
  for (const { x, z, length, width } of [HOME_AIRFIELD.runway, AIRPORT.runway, CAPITAL.runway]) for (let k = -length / 2; k <= length / 2; k += 4) for (const side of [-1, 0, 1]) bad.push(...touching(x + k, z + side * width / 2, 5).map(hit => `runway: ${hit}`))
  const slots = [HOUSE.stateSlot, ...HOUSE.carSlots, ...STATE_GARAGE.bays, ...CITY_GARAGES.flatMap(g => g.bays)].map(s => [s, 4]), pads = [HOUSE.helipad, CAPITAL.helipad, AIRPORT.helicopterSlot, ...CITY_GARAGES.map(g => g.helipad)].map(s => [s, 10])
  const stands = [...STATE_ONE.stops, HOME_AIRFIELD.planeSlot, AIRPORT.planeSlot, ...Object.values(HOME_AIRFIELD.jetSlots), ...CAPITAL.aircraft, ...TOWERS.map(t => t.plane)].map(s => [s, 13])
  for (const [slot, r] of [...slots, ...pads, ...stands]) bad.push(...touching(slot.x, slot.z, r).map(hit => `stand ${slot.x}, ${slot.z}: ${hit}`))
  none(bad)
})
test('doors and parking bays stay free', () => {
  const bad = []
  for (const door of plan.doors) bad.push(...touching(door.x, door.z, 1.2).map(hit => `door: ${hit}`))
  for (const bay of [...plan.parking, ...air.parking]) bad.push(...touching(bay.x, bay.z, 2).map(hit => `bay: ${hit}`))
  none(bad)
})
test('the twelve security cars still find their places at home', () => {
  const people = { createOfficer: () => ({ object: new Group(), update() {}, dispose() {} }) }, car = () => { const g = new Group(); g.userData = { dims: { length: 5.4, width: 2.1, height: 2.4 } }; return g }
  const guards = createGuards({ scene: new Scene(), map, colliders, people, makePolice: car, makeSuv: car }); guards.setCount(12); assert.equal(guards.state.count, 12)
  // Soldiers stand and walk where nothing is in the way, also with those cars there.
  const bad = [], any = () => true
  for (const site of SITES) {
    for (const p of site.posts) bad.push(...touching(p.x, p.z, .35, any).map(hit => `post of ${site.id} ${p.x}, ${p.z}: ${hit}`))
    for (const way of site.patrols) for (let i = 1; i < way.length; i++) { const [a, b] = [way[i - 1], way[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) bad.push(...touching(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, .75, any).map(hit => `patrol of ${site.id}: ${hit}`)) }
  }
  guards.destroy(); none(bad)
})
test('geometry is finite and small', () => {
  let total = 0
  for (const zone of plan.zones.values()) if (zone.region === 'security') for (const g of Object.values(zone.sets)) if (g) { total += g.triangles; assert.ok(g.pos.subarray(0, g.v * 3).every(Number.isFinite)) }
  assert.ok(total > 20000 && total < 160000, `${total} triangles`); console.log(`${total} triangles`)
})

test('new launchers have concrete platforms and solids clear of roads, parking and existing structures', () => {
  for (const battery of BATTERIES) {
    assert.ok(battery.more.length >= 1 && battery.more.length <= 2, battery.id)
    for (const [i, point] of battery.more.entries()) {
      const id = `battery-${battery.id}-${i + 2}`, area = map.areas.find(a => a.id === id), zone = plan.zones.get(id)
      assert.ok(zone?.sets.solid && zone.sets.far, id)
      assert.ok(area && area.x === point.x && area.z === point.z, id)
      const { x, z, y, hx, hz } = area, r = Math.hypot(hx, hz), bad = [], hit = {}
      assert.equal(map.heightAt(x, z), y)
      for (const dx of [.001 - hx, 0, hx - .001]) for (const dz of [.001 - hz, 0, hz - .001]) {
        assert.equal(map.groundAt(x + dx, z + dz).area?.id, id)
        assert.ok(Math.abs(map.terrainAt(x + dx, z + dz) - y) < .5, `${id}: unsupported corner`)
        const road = map.quickRoad(x + dx, z + dz)
        assert.ok(!road || road.dist > road.road.halfWidth + 1.2, `${id}: beside ${road?.road.id}`)
      }
      const launcher = plan.owned.find(s => s.x === x && s.z === z && s.minY === y && s.maxY > y + 4)
      assert.ok(launcher, id)
      colliders.query(x, z, r, shape => {
        const onPlatform = shape.tag === 'prop' && shape.minY >= y && Math.abs(shape.x - x) <= hx - 1 && Math.abs(shape.z - z) <= hz - 1
        if (!onPlatform && shape.minY < y + 7 && shape.maxY > y && colliders.circleHit(shape, x, z, r, hit)) bad.push(`${id}: ${shape.tag} at ${shape.x}, ${shape.z}`)
      })
      for (const slot of [...plan.doors, ...plan.parking, ...air.parking, ...STATE_ONE.stops, HOME_AIRFIELD.planeSlot, AIRPORT.planeSlot, ...Object.values(HOME_AIRFIELD.jetSlots), ...CAPITAL.aircraft, ...TOWERS.map(t => t.plane)]) {
        if (Math.hypot(slot.x - x, slot.z - z) < r + 5) bad.push(`${id}: stand at ${slot.x}, ${slot.z}`)
      }
      none(bad)
    }
  }
})

test('each battery rotates through its launchers, fires a delayed second visual, and uses tracer fire on the last nearby track', () => {
  for (const battery of BATTERIES) {
    const smoke = [], glow = [], sky = createSkyFight({ map, near: true, sparks: { smoke: { add: (...a) => smoke.push(a) }, glow: { add: (...a) => glow.push(a) } } })
    const points = launchPoints(battery), launches = () => smoke.filter(a => a[6].life === 6)
    const tracers = () => glow.filter(a => Math.hypot(a[3], a[4], a[5]) > 1000)
    sky.clear(battery)
    for (let i = 0; i < points.length; i++) {
      const track = { id: i + 1, flight: 15, u: .5, worth: 1, status: 'locked' }, before = launches().length
      const another = { id: 99, status: 'waiting' }
      sky.fired(track); sky.update(.34, [track, another], 2.4, true); assert.equal(launches().length, before + 14)
      sky.update(.02, [track, another], 2.4, true); assert.equal(launches().length, before + 28)
      assert.equal(tracers().length, 0)
      for (let k = 0; k < 2; k++) {
        const { x, z } = points[(i * 2 + k) % points.length], point = launches()[before + 14 * k]
        assert.deepEqual(point.slice(0, 3), [x + LAUNCHER_MUZZLE.x, map.heightAt(x, z) + LAUNCHER_MUZZLE.y - 2, z + LAUNCHER_MUZZLE.z])
      }
    }
    const last = { id: 1, flight: 15, u: .65, worth: 1, status: 'locked' }
    sky.update(.1, [last], 2.4, false); assert.equal(tracers().length, 0)
    sky.update(.1, [last], 2.4, true); assert.ok(tracers().length > 0, battery.id)
    assert.ok(tracers().every(a => gunsOf(battery).some(({ x, z }) => a[0] === x + GUN_MUZZLE.x && a[1] === map.heightAt(x, z) + GUN_MUZZLE.y && a[2] === z)))
  }
})

test('patrols walk at an even pace, rest at the end and come back', () => {
  const { posts } = planPosts(map); assert.ok(posts.length > 90)
  for (const post of posts.filter(p => p.way)) {
    let last = null
    for (let t = 0; t < 2 * (post.way.total / 1.25 + 4); t += .5) { post.way.clock = t; walk(post, map); assert.ok(Number.isFinite(post.x + post.y + post.z + post.heading)); if (last && !post.way.loop) assert.ok(Math.hypot(post.x - last.x, post.z - last.z) < 1.9, `${post.site} jumps`); last = { x: post.x, z: post.z } }
    post.way.clock = 0
  }
})
/** The moving part with dummies instead of people. */
function run() {
  const scene = new Scene(), camera = new PerspectiveCamera(50, 1.6), dummy = () => ({ object: new Group(), state: {}, avatar: { stop() {}, setMotion() {}, dispose() {} }, salute() { this.greeted = (this.greeted || 0) + 1 }, shadow() {}, update() {} })
  return { security: createSecurity({ scene, map, colliders, people: null, make: dummy }), camera, look(x, z, heading) { camera.position.set(x, map.heightAt(x, z) + 1.7, z); camera.rotation.set(0, -heading, 0); camera.updateMatrixWorld() } }
}
const player = (x, z, more) => ({ x, z, y: map.heightAt(x, z), speed: 0, heading: 0, body: null, ...more })
test('barriers are open in time for a fast car and close again', () => {
  const { security } = run(), camera = new PerspectiveCamera()
  for (const gate of security.gates) for (const way of [1, -1]) for (const v of [6, 16]) {
    const s = Math.sin(gate.heading) * way, c = Math.cos(gate.heading) * way, body = { x: 0, z: 0, vx: s * v, vz: -c * v, hl: 2.5, hw: 1, heading: gate.heading }
    for (let i = 0; i < 40; i++) security.update(.1, player(gate.x + 60, gate.z), camera); assert.ok(gate.open < .05, 'closed when nobody comes')
    for (let d = -100; d < 30; d += v / 30) { body.x = gate.x + s * d; body.z = gate.z - c * d; security.update(1 / 30, player(body.x, body.z, { body, speed: v }), camera); if (Math.abs(d) < 3) assert.ok(gate.open > .95, `${gate.kind} at ${gate.x}, ${gate.z} is ${gate.open.toFixed(2)} open`) }
  }
  security.destroy()
})
test('all vehicle sources and a runner can pass the checkpoints, and parked cars leave them closed', () => {
  const { security, camera } = run(), dt = 1 / 30
  for (const gate of security.gates) {
    const s = Math.sin(gate.heading), c = Math.cos(gate.heading), observer = player(gate.x + c * 110, gate.z + s * 110)
    const body = { x: gate.x - s * 8, z: gate.z + c * 8, y: gate.y, heading: gate.heading, hl: 2.8, hw: 1.2, height: 2.1, vx: 0, vz: 0 }
    for (let i = 0; i < 90; i++) security.update(dt, observer, camera, [body])
    assert.equal(gate.open, 0, 'closed beside a parked car')
    for (const [kind, speed, lane, dir] of [['player', 45, 0, 1], ['escort', 35, -1.5, 1], ['police', 40, 1.5, -1], ['traffic', 30, -1.5, -1], ['runner', 5.6, 0, 1]]) {
      body.vx = s * speed * dir; body.vz = -c * speed * dir; body.heading = gate.heading + (dir < 0 ? Math.PI : 0)
      for (let d = -125; d < 20; d += speed * dt) {
        body.x = gate.x + c * lane + s * d * dir; body.z = gate.z + s * lane - c * d * dir
        const center = kind === 'player' ? player(body.x, body.z, { body, speed }) : kind === 'runner' ? player(body.x, body.z, { speed }) : observer
        security.update(dt, center, camera, kind === 'runner' ? [] : [body])
        if (Math.abs(d) < (kind === 'runner' ? 1 : body.hl + 2)) assert.equal(gate.open, 1, `${kind} at ${gate.x}, ${gate.z}`)
      }
      for (let i = 0; i < 115; i++) security.update(dt, observer, camera)
      assert.equal(gate.open, 0, `closed after ${kind}`)
    }
  }
  security.destroy()
})
test('soldiers remain supported and clear of solids and vehicles while stepping aside or patrolling', () => {
  const dt = 1 / 30, hit = {}
  for (const site of SITES) {
    const { security, camera, look } = run(), post = site.posts[0], observer = player(post.x, post.z + 5)
    const car = { x: post.x, y: 0, z: post.z, heading: Math.PI / 2, hl: 2.5, hw: 1, height: 2, cos: 0, sin: 1, kind: 'box' }
    look(observer.x, observer.z, post.heading); security.update(dt, observer, camera)
    assert.ok(security.pool.some(man => man.post?.site === site.id && Math.hypot(man.x - post.x, man.z - post.z) < 1), site.id)
    for (let i = 0; i < 360; i++) {
      car.x = post.x + (i < 120 ? (i - 60) / 3 : 0); car.y = map.heightAt(car.x, car.z); car.vx = i < 120 ? 10 : 0
      const driving = i < 120 ? observer : player(car.x, car.z, { body: car })
      security.update(dt, driving, camera, [car])
      for (const man of security.pool) if (man.post) {
        const { x, y, z } = man
        if (man.post.kind === 'tower') assert.equal(y, colliders.roofAt(x, z, y))
        else assert.equal(y, map.heightAt(x, z))
        colliders.query(x, z, .33, shape => {
          if (shape.maxY > y + .04 && shape.minY < y + 1.8) assert.ok(!colliders.circleHit(shape, x, z, .33, hit), `${man.post.site}: inside ${shape.tag}`)
        })
        if (y + 1.8 > car.y && y < car.y + car.height) assert.ok(!colliders.circleHit({ ...car, hx: car.hw, hz: car.hl }, x, z, .33, hit), `${man.post.site}: inside a car`)
      }
    }
    security.destroy()
  }
})
test('soldiers never appear or vanish close by in view, and they salute', () => {
  const { security, camera, look } = run(); let x = -784, z = 690, seen = new Map()
  look(x, z, Math.PI); security.update(1 / 30, player(x, z), camera); assert.ok(security.state.count >= 14, `${security.state.count} soldiers at home`)
  for (let i = 0; i < 3000; i++) {
    const h = Math.PI + Math.sin(i / 200) * 2; x = -784 + Math.sin(i / 300) * 150; z = 690 + Math.sin(i / 210) * 140; look(x, z, h); security.update(1 / 30, player(x, z, { speed: 5 }), camera)
    const now = new Map(security.pool.filter(m => m.post).map(m => [m.post, { x: m.x, z: m.z }])), visible = p => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); return d < 88 && d > 3 && (dx * Math.sin(h) - dz * Math.cos(h)) / d > .5 }
    for (const [post, p] of now) if (i && !seen.has(post)) assert.ok(!visible(p), `appears at ${p.x}, ${p.z}`); for (const [post, p] of seen) if (!now.has(post)) assert.ok(!visible(p), `vanishes at ${p.x}, ${p.z}`)
    seen = now
  }
  look(-764, 695, 0); for (let i = 0; i < 60; i++) security.update(1 / 30, player(-764, 697), camera); assert.ok(security.pool.some(m => m.soldier.greeted))
  security.setLevel(0); security.update(1 / 30, player(-764, 697), camera); assert.ok(security.state.count <= 8); security.destroy()
})
