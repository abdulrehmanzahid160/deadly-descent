import test from 'node:test'
import assert from 'node:assert/strict'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AIR_BASE, BATTERIES, STATE_ONE, TOWERS } from '../src/open/core/mapData.js'
import { planBuildings } from '../src/open/buildings/layout.js'
import { extendGround } from '../src/open/buildings/ground.js'
import { planAirports } from '../src/open/airports/plan.js'
import { createAutoland } from '../src/open/aircraft/autoland.js'
import { createReception } from '../src/open/aircraft/reception.js'
import { createJetSim } from '../src/open/aircraft/jet-sim.js'
import { JET_TYPES } from '../src/open/aircraft/jet-types.js'
import { onRunway } from '../src/open/aircraft/flight-assist.js'
import { planArrival } from '../src/open/aircraft/shuttle.js'

const map = createWorldMap(), colliders = createColliders(), plan = planBuildings({ map, colliders })
extendGround(map, plan.ground.surfaceAt)
const siteColliders = createColliders(), site = planAirports({ map, colliders: siteColliders })
extendGround(map, site.ground.surfaceAt)
const { runway } = AIR_BASE, Y = map.pads.base.y, out = { nx: 0, nz: 0, depth: 0 }
/** Shapes within r of a point that reach below the given room. */
function near(x, z, r, room = 7, grid = colliders) { const found = []; grid.query(x, z, r, s => { if (s.minY < Y + room && s.maxY > Y + .12 && grid.circleHit(s, x, z, r, out)) found.push(`${s.tag} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`) }); return found }
function clear(route, r, room, grid) { for (let i = 1; i < route.length; i++) { const [ax, az] = route[i - 1], [bx, bz] = route[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2); for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; assert.deepEqual(near(x, z, r, room, grid), [], `blocked at ${x.toFixed(0)}, ${z.toFixed(0)}`) } } }

test('the registered site leaves aircraft lanes and the gate clear, with solid walls and fence', () => {
  const cab = TOWERS.find(item => item.id === 'base'), { command, gate, shelters } = AIR_BASE
  const inspect = (x, z, r = .2, room = 1.8) => near(x, z, r, room, siteColliders)
  for (const id of ['command', 'gate', 'tower', 'shelter-0', 'shelter-1', 'shelter-2', 'shelter-3']) {
    const zone = site.zones.get(`base-${id}`)
    assert.equal(zone?.region, 'air-base', id); assert.ok(zone.sets.solid.v && zone.sets.far.v, id)
  }
  clear([[runway.x, runway.z - runway.length / 2], [runway.x, runway.z + runway.length / 2]], 19, 13, siteColliders)
  clear([[-1608, -299], [-1608, 359]], 14, 10, siteColliders)
  for (const { x, z } of [...shelters, ...AIR_BASE.aircraft]) clear([[x, z], [-1608, z]], 5.6, 4.4, siteColliders)
  clear([[cab.plane.x, cab.plane.z], [-1608, cab.plane.z]], 5.6, 4.4, siteColliders)
  clear([[-1520, cab.door.z], [cab.door.x, cab.door.z]], .6, 2.1, siteColliders)
  clear([[-1440, gate.z], [-1530, gate.z], [-1530, -240]], 2, 3.5, siteColliders)
  for (const [x, z] of [[cab.x, cab.z], [command.x - command.hx + .05, command.z], [-1467, gate.z - 6.2], [-1467, gate.z - 20], [-1655, -351], [-1504, -222 + 7.9], [-1491.2, -222]]) assert.ok(inspect(x, z).length, `no wall at ${x}, ${z}`)
})

test('the highway stays smooth beside the base, and the gate road meets it without a step', () => {
  const road = map.roadById.highway; for (let i = 1; i < road.segments; i++) assert.ok(Math.abs(road.ys[i + 1] - 2 * road.ys[i] + road.ys[i - 1]) < .03, `bend at ${road.xs[i].toFixed(0)}, ${road.zs[i].toFixed(0)}`)
  const lane = map.roadById['base-road']; for (let i = 1; i <= lane.segments; i++) assert.ok(Math.abs(lane.ys[i] - lane.ys[i - 1]) / lane.step < .15, `step at ${lane.xs[i].toFixed(0)}: ${(lane.ys[i] - lane.ys[i - 1]).toFixed(2)}`)
  assert.equal(map.placeName(-1560, 30), AIR_BASE.name)
})
test('runway and taxiways are paved, level and free', () => {
  for (const area of map.areas.filter(a => a.id.startsWith('base-') && /runway|taxi/.test(a.id))) for (let a = -1; a <= 1; a += .1) for (let b = -1; b <= 1; b += .02) { const x = area.x + a * area.hx, z = area.z + b * area.hz; assert.deepEqual(near(x, z, .3), [], area.id); assert.ok(Math.abs(map.heightAt(x, z) - Y - .06) < .01) }
  clear([[runway.x, runway.z - 370], [runway.x, runway.z + 370]], runway.width / 2 + 5); clear([[-1608, -299], [-1608, 359]], 14)
  for (const { x, z } of AIR_BASE.aircraft) clear([[x, z], [-1608, z]], 5.6)
  assert.ok(onRunway(runway.x, runway.z, 0) && onRunway(runway.x + 10, runway.z - 300, Math.PI)); assert.ok(!onRunway(runway.x + 60, runway.z, 0) && !onRunway(runway.x, runway.z, Math.PI / 2))
})
test('planes land by themselves from both ends', () => {
  const model = { dims: { length: 14, span: 12, height: 4, halfWidth: 1, noseZ: -9, tailZ: 5, wingZ: 0, wingY: 1.8 }, gear: { noseZ: -6, mainZ: 0, track: 1.6, radius: .34 } }, ends = new Set()
  for (const [z, heading] of [[1250, 0], [-1150, Math.PI]]) {
    const body = createJetSim(JET_TYPES.fighter, model, { map, colliders }), pilot = createAutoland({ map }); body.place(runway.x + 20, z, heading)
    Object.assign(body, { y: map.heightAt(body.x, z) + 110, altitude: 110, onGround: false, engine: 1, vx: 0, vz: -Math.cos(heading) * 90, airspeed: 90 }); assert.ok(pilot.start(body, AIR_BASE.name)); let down = null
    for (let i = 0; i < 9000 && pilot.state.on && !body.crashed; i++) { body.update(1 / 30, pilot.controls(1 / 30, body)); if (body.onGround) down ??= { x: body.x, z: body.z, way: Math.cos(body.heading) } }
    assert.ok(down && !body.crashed && body.canExit && Math.abs(down.x - runway.x) < runway.width / 2, JSON.stringify(down)); ends.add(Math.sign(down.way))
  }
  assert.equal(ends.size, 2)
})
test('the limousine waits beside the runway, whichever way the plane comes in', () => {
  for (const dir of [1, -1]) {
    const car = { body: { kind: 'car', x: 500, z: 250, heading: 0, hl: 3.4, hw: 1.1, height: 1.5, speed: 0, place(x, z, h) { Object.assign(this, { x, z, heading: h }) }, repair() {} } }
    const reception = createReception({ map, colliders, pads: [], cars: () => [car] }), body = { kind: 'plane', x: runway.x, z: runway.z + dir * 700, y: Y + 60, heading: dir > 0 ? 0 : Math.PI, vx: 0, vz: -dir * 60, onGround: false, crashed: false, hl: 7, hw: 1 }
    reception.update(1, { kind: 'plane', body }, []); assert.equal(reception.state.phase, 'waiting'); const across = Math.abs(car.body.x - runway.x)
    assert.ok(across > runway.width / 2 + 3 && across < runway.width / 2 + 9, `${across}`); assert.ok(Math.abs(car.body.z - runway.z) < runway.length / 2)
  }
})
test('an arrival is the same on every runway, only turned', () => {
  const east = { x: 0, z: 0, length: 690, heading: Math.PI / 2 }, north = { ...east, heading: 0 }, a = planArrival(east, { x: 120, z: 95 }), b = planArrival(north, { x: 95, z: -120 }), p = {}, q = {}; assert.ok(Math.abs(a.total - b.total) < 1e-9)
  for (let d = 0; d <= a.total; d += 25) { a.at(d, p); b.at(d, q); assert.ok(Math.hypot(p.x + q.z, p.z - q.x) < 1e-6 && Math.abs(p.up - q.up) < 1e-9); assert.ok(Math.abs(Math.sin((p.heading - q.heading - Math.PI / 2) / 2)) < 1e-6) }
})
test('the base has its own stop, tower and battery', () => {
  const stop = STATE_ONE.stops.find(item => item.id === 'base'), tower = TOWERS.find(item => item.id === 'base'); assert.ok(stop && tower && BATTERIES.some(item => item.id === 'base'))
  assert.equal(map.groundAt(stop.x, stop.z, {}).surface, 'concrete'); assert.equal(map.groundAt(tower.plane.x, tower.plane.z, {}).surface, 'concrete')
})
