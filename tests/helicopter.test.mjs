import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { seeded } from '../src/open/core/noise.js'
import { HOUSE, LAKE, PLAY_LIMIT } from '../src/open/core/mapData.js'
import { createHeliSim } from '../src/open/aircraft/heli-sim.js'

const map = createWorldMap(), DT = 1 / 60, PAD = HOUSE.helipad
function setup(colliders = createColliders()) {
  const events = [], heli = createHeliSim({ map, colliders, emit: (type, data) => events.push({ type, ...data }) })
  heli.place(PAD.x, PAD.z, PAD.heading)
  const fly = (seconds, input = {}, each) => { for (let t = 0; t < seconds; t += DT) { heli.update(DT, input); each?.() } return heli }
  const crashed = () => events.some(e => e.type === 'crashed' && e.kind === 'heli')
  /** Puts it in the air with the rotor at full speed. */
  const airborne = (x, z, height, heading = 0) => {
    heli.place(x, z, heading); fly(4, {}); fly(.3, { lift: 1 })
    heli.y = map.heightAt(x, z) + height; heli.vx = heli.vy = heli.vz = 0; fly(.5, {})
    return heli
  }
  return { heli, events, fly, crashed, airborne, colliders }
}
const kmh = heli => Math.hypot(heli.vx, heli.vz) * 3.6
const finite = heli => ['x', 'y', 'z', 'heading', 'pitch', 'roll', 'vx', 'vy', 'vz', 'yawRate', 'engine', 'airspeed', 'altitude', 'verticalSpeed', 'health'].every(k => Number.isFinite(heli[k]))

test('parked at home: on the pad, at rest, open', () => {
  const { heli, fly } = setup(), x = heli.x, y = heli.y, z = heli.z
  fly(5, null)
  assert.ok(heli.onGround && heli.canExit && heli.engine === 0 && heli.altitude < .01)
  assert.ok(Math.hypot(heli.x - x, heli.y - y, heli.z - z) < .01)
})
test('takes off once the rotor is up to speed, then hovers hands off for 30 s', () => {
  const { heli, fly } = setup()
  let lifted = 0, t = 0
  fly(7, { lift: 1 }, () => { t += DT; if (!lifted && !heli.onGround) lifted = t })
  console.log(`# off the ground after ${lifted.toFixed(1)} s, ${heli.altitude.toFixed(0)} m up after 7 s`)
  assert.ok(lifted > 1 && lifted < 5 && heli.altitude > 12 && !heli.canExit)
  fly(3)
  const { x, y, z, heading } = heli
  let low = Infinity, high = -Infinity
  fly(30, {}, () => { low = Math.min(low, heli.y); high = Math.max(high, heli.y) })
  console.log(`# 30 s hover: height ${(high - low).toFixed(3)} m, drift ${Math.hypot(heli.x - x, heli.z - z).toFixed(2)} m`)
  assert.ok(high - low < .5 && Math.abs(heli.y - y) < .5 && Math.hypot(heli.x - x, heli.z - z) < 2 && Math.abs(heli.heading - heading) < .05)
})
test('flies forward at about 220 km/h with the nose down and stops when the key is let go', () => {
  const { heli, fly, airborne } = setup()
  airborne(PAD.x, PAD.z, 160)
  let half = 0, t = 0, dip = 0
  fly(16, { forward: 1 }, () => { t += DT; dip = Math.min(dip, heli.pitch); if (!half && kmh(heli) > 100) half = t })
  const top = kmh(heli), from = heli.z
  assert.ok(top > 200 && top < 240, `top speed ${top}`)
  assert.ok(half > 1.5 && half < 8 && dip < -.12)
  fly(1); assert.ok(kmh(heli) > 90, 'it has momentum')
  fly(11)
  console.log(`# 0-100 km/h ${half.toFixed(1)} s, top ${top.toFixed(0)} km/h, stops in ${(from - heli.z).toFixed(0)} m, nose down ${(-dip * 57.3).toFixed(0)} deg`)
  assert.ok(kmh(heli) < 4 && !heli.crashed)
})
test('turns, slides sideways, backs up, climbs and sinks the right way', () => {
  const { heli, fly, airborne } = setup()
  airborne(PAD.x, PAD.z, 120)
  let x = heli.x, y = heli.y, z = heli.z
  fly(3, { strafe: 1 }); assert.ok(heli.x > x + 10 && heli.roll > 0); fly(5)
  z = heli.z; fly(4, { forward: -1 }); assert.ok(heli.z > z + 10); fly(5)
  y = heli.y; fly(3, { lift: 1 }); assert.ok(heli.y > y + 15 && heli.verticalSpeed > 6); fly(3)
  y = heli.y; fly(3, { lift: -1 }); assert.ok(heli.y < y - 10); fly(3)
  fly(1.4, { turn: 1 }); assert.ok(heli.heading > .8 && heli.heading < 2.4)
  x = heli.x; fly(3, { forward: 1 }); assert.ok(heli.x > x)
})
test('soft ceiling near 700 m', () => {
  const { heli, fly, airborne } = setup()
  airborne(PAD.x, PAD.z, 500); fly(60, { lift: 1 })
  console.log(`# ceiling ${heli.y.toFixed(0)} m`)
  assert.ok(heli.y > 640 && heli.y < 740 && Math.abs(heli.vy) < 1)
})
test('comes back and lands softly on the home helipad with the down key held', () => {
  const { heli, fly, airborne, events } = setup()
  airborne(PAD.x, PAD.z, 40); fly(25, { lift: -1 })
  assert.ok(heli.onGround && heli.health === 1 && !events.some(e => e.type === 'crashed'))
  assert.ok(Math.hypot(heli.x - PAD.x, heli.z - PAD.z) < PAD.r && Math.abs(heli.y - map.groundAt(PAD.x, PAD.z).y) < .05)
  fly(1, null); assert.ok(heli.canExit)
  fly(5, { lift: 1 }); assert.ok(!heli.onGround, 'it can leave again')
})
test('lands on a flat roof and stays there', () => {
  const { heli, fly, airborne, colliders } = setup(), ground = map.heightAt(PAD.x, PAD.z), roof = ground + 14
  colliders.addBox({ x: PAD.x, z: PAD.z, hx: 12, hz: 12, minY: ground - 2, maxY: roof, tag: 'building', landable: true })
  airborne(PAD.x, PAD.z, 40); fly(20, { lift: -1 })
  assert.ok(heli.onGround && Math.abs(heli.y - roof) < .05 && heli.health === 1 && heli.altitude < .05)
  fly(12, null); assert.ok(Math.abs(heli.y - roof) < .05 && heli.canExit)
  fly(8, { lift: 1 }); assert.ok(heli.y > roof + 5)
})
test('the rotor has stopped within 3 s of getting out', () => {
  const { heli, fly } = setup()
  fly(5, {}); assert.equal(heli.engine, 1); fly(2.9, null); assert.equal(heli.engine, 0)
})
test('getting out in the air lets it settle by itself', () => {
  const { heli, fly, airborne } = setup()
  airborne(PAD.x, PAD.z, 30); fly(40, null)
  assert.ok(heli.onGround && !heli.crashed && heli.canExit)
})
test('hard hits damage, very hard hits wreck, repair restores', () => {
  for (const [fall, low, high] of [[3, 1, 1], [8, .2, .95], [18, 0, 0]]) {
    const { heli, fly, airborne, crashed } = setup()
    airborne(PAD.x, PAD.z, 3); heli.vy = -fall; heli.y = map.groundAt(PAD.x, PAD.z).y + .05; fly(.1)
    assert.ok(heli.health >= low && heli.health <= high, `${fall} m/s leaves ${heli.health}`)
    assert.equal(crashed(), high === 0); assert.equal(heli.crashed, high === 0)
    fly(6, null); heli.repair(); assert.ok(heli.health === 1 && !heli.crashed && finite(heli))
  }
})
test('flying into a building at speed is a crash and it never ends up inside', () => {
  const { heli, fly, airborne, crashed, colliders } = setup()
  airborne(PAD.x, PAD.z, 60)
  colliders.addBox({ x: PAD.x, z: PAD.z - 260, hx: 30, hz: 10, minY: 0, maxY: 600, tag: 'building' })
  fly(14, { forward: 1 }); assert.ok(crashed() && heli.z > PAD.z - 250)
  fly(10, null); assert.ok(finite(heli) && heli.z > PAD.z - 250)
})
test('water: splash, crash, sinks a little', () => {
  const { heli, fly, airborne, crashed, events } = setup()
  airborne(LAKE.x, LAKE.z, 0); heli.crashed = false; heli.health = 1; heli.inWater = false; events.length = 0
  heli.y = map.lake.y + 25; heli.onGround = false; heli.engine = 1; fly(15, { lift: -1 })
  assert.equal(events.filter(e => e.type === 'splash').length, 1); assert.ok(crashed() && heli.y < map.lake.y + .5 && finite(heli))
})
test('terrain: holding forward into the mountains climbs over them; the edge of the map turns it back', () => {
  for (let k = 0; k < 8; k++) {
    const { heli, fly, airborne } = setup()
    airborne(PAD.x, PAD.z, 60, k * Math.PI / 4)
    fly(75, { forward: 1 }, () => assert.ok(Math.abs(heli.x) <= PLAY_LIMIT && Math.abs(heli.z) <= PLAY_LIMIT))
    assert.ok(!heli.crashed, `crashed on heading ${k * 45}`)
  }
})
test('any input and any frame time keep it finite', () => {
  const random = seeded(77), odd = [NaN, Infinity, -Infinity, undefined, null, 'x', 5, -9], dts = [.1, .1, 1 / 30, 1 / 144, 0, .5, NaN, -1]
  for (let run = 0; run < 12; run++) {
    const { heli } = setup(), value = () => random() < .06 ? odd[Math.floor(random() * odd.length)] : random() * 2 - 1
    let input = {}
    for (let i = 0; i < 2500; i++) {
      if (i % 25 === 0) input = random() < .05 ? null : { forward: value(), turn: value(), strafe: value(), lift: random() < .6 ? Math.abs(Number(value()) || 0) : value() }
      if (i % 700 === 699) heli.repair()
      heli.update(random() < .1 ? dts[Math.floor(random() * dts.length)] : .1 * random(), input)
      assert.ok(finite(heli) && heli.health >= 0 && heli.health <= 1 && heli.engine >= 0 && heli.engine <= 1, `run ${run} step ${i}`)
      assert.ok(heli.y > map.lake.y - 5 && heli.y < 760)
    }
  }
})
test('same flight at 30 and 144 frames per second', () => {
  const end = [30, 144].map(rate => { const { heli, airborne } = setup(); airborne(PAD.x, PAD.z, 80); for (let i = 0; i < rate * 6; i++) heli.update(1 / rate, { forward: 1, turn: .3 }); return heli })
  assert.ok(Math.hypot(end[0].x - end[1].x, end[0].z - end[1].z) < 8)
})
test('model file: the parts the code looks for, a small download, the author credited', () => {
  const file = fs.readFileSync(new URL('../public/models/aircraft/helicopter.glb', import.meta.url)), gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)))
  const names = gltf.nodes.map(n => n.name), triangles = gltf.meshes.flatMap(m => m.primitives).reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0)
  for (const name of ['outer', 'back', 'inner', 'glass', 'seats', 'dash', 'dashboard', 'mainHub', 'mainBlades', 'tailRotor']) assert.ok(names.includes(name), name)
  console.log(`# ${(file.length / 2 ** 20).toFixed(2)} MB, ${triangles} triangles`)
  assert.ok(file.length < 1.7 * 2 ** 20 && triangles < 60000)
  assert.match(fs.readFileSync(new URL('../public/credits-helicopter.txt', import.meta.url), 'utf8'), /GRIP420[\s\S]*CC BY 4\.0/)
})
