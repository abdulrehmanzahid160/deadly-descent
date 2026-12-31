import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { createBoatSim } from '../src/open/boats/boat-sim.js'
import { createBoatModel } from '../src/open/boats/boat-model.js'

const map = createWorldMap()
const east = Math.PI / 2
const waters = [
  { name: 'Mirror Lake', x: map.lake.x - 170, z: map.lake.z, level: map.lake.y, wave: .12,
    shallow: [-67, 30, 0], shore: [-180, 30, east], oblique: 1.8 },
  { name: map.sea.name, x: -1450, z: 1800, level: map.sea.y, wave: .30,
    shallow: [-1120, 1627, east], shore: [-1450, 1720, 0], oblique: Math.PI / 5 },
]

function near(value, expected, tolerance, name) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${name}: ${value}, wanted ${expected} ± ${tolerance}`)
}

const depth = (x, z) => (map.waterAt(x, z) ?? -Infinity) - map.heightAt(x, z)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function launch({ x, z, level }, { colliders = createColliders(), emit } = {}) {
  const sim = createBoatSim({ map, colliders, emit })
  sim.body.place(x, z, east)
  assert.equal(sim.body.y, level)
  return sim
}

function run(sim, seconds, input, hz = 60, sample) {
  for (let i = 0; i < seconds * hz; i++) {
    sim.step(1 / hz, input)
    sample?.(sim.body)
  }
}

function assertAfloat(body, level) {
  const { x, z, heading, hl, hw } = body, sh = Math.sin(heading), ch = Math.cos(heading)
  assert.equal(map.waterAt(x, z), level)
  assert.equal(body.inWater, true)
  assert.equal(body.onGround, false)
  for (const [f, r] of [[0, 0], [hl, 0], [-hl, 0], [0, hw], [0, -hw], [-hl * .9, hw * .76], [-hl * .9, -hw * .76]]) {
    assert.ok(depth(x + sh * f + ch * r, z - ch * f + sh * r) > 0, 'hull reached dry ground')
  }
}

for (const water of waters) {
  test(`${water.name}: throttle, speed, planing, boost and wake`, () => {
    const sim = launch(water), { body } = sim
    assert.equal(body.wake.strength, 0)
    assert.equal(body.speed, 0)
    let peakPitch = 0
    run(sim, 5, { throttle: 1 }, 60, b => { peakPitch = Math.max(peakPitch, b.pitch) })
    near(body.speed, 15, 1, 'speed after 5 s')
    near(body.z, water.z, .001, 'straight course')
    assert.ok(body.x > water.x + 32 && body.x < water.x + 45)
    assert.ok(peakPitch > .10 && peakPitch < .18, `bow rise was ${peakPitch} rad`)
    assert.ok(body.wake.strength > .35 && body.wake.strength < .85)
    run(sim, 7, { throttle: 1 })
    near(body.speed, 24, .15, 'top speed')
    assert.ok(Math.abs(body.pitch) < .02, 'boat levels out on plane')
    near(body.wake.x, body.x - body.hl, .001, 'stern x')
    near(body.wake.z, body.z, .001, 'stern z')
    assert.equal(body.wake.heading, east)
    near(body.wake.strength, 1, .015, 'full wake')
    assertAfloat(body, water.level)

    body.place(water.x, water.z, east)
    run(sim, 16, { throttle: 1, boost: true })
    near(body.speed, 31, .15, 'boosted top speed')
    assert.equal(body.boosting, true)
    assert.ok(body.wake.strength <= 1)
    assertAfloat(body, water.level)
  })

  test(`${water.name}: coasting, signed reverse and the car brake control`, () => {
    const sim = launch(water), { body } = sim
    run(sim, 11, { throttle: 1 })
    near(body.speed, 24, .15, 'initial speed')
    let stopped = Infinity
    let frame = 0, last = body.speed
    run(sim, 10, undefined, 60, b => {
      frame++
      assert.ok(b.speed <= last + 1e-8)
      if (b.speed === 0 && stopped === Infinity) stopped = frame / 60
      last = b.speed
    })
    near(stopped, 8, .8, 'coasting time')
    assert.equal(body.wake.strength, 0)
    assert.equal(body.canExit, true)
    for (const reverse of [{ throttle: -1, boost: true }, { throttle: 0, brake: 1 }]) {
      body.place(water.x, water.z, east)
      body.update(1 / 60, reverse)
      run(sim, 3, reverse)
      near(body.speed, -4, .05, 'reverse speed')
      assert.ok(body.x < water.x - 8)
      assert.ok(body.reversing)
      assert.equal(body.boosting, false)
    }
  })

  test(`${water.name}: turns both ways, banks inward and damps side slip`, () => {
    const sim = launch(water), { body } = sim
    for (const steer of [-1, 1]) {
      body.place(water.x, water.z, east)
      run(sim, 5, { throttle: 15 / 24 })
      const turn = { throttle: 15 / 24, steer }
      run(sim, 3, turn)
      const start = { x: body.x, z: body.z, heading: body.heading }
      run(sim, 4, turn)
      near(body.speed, 15, .25, 'turning speed')
      assert.ok((body.heading - start.heading) * steer > 1.9)
      near(distance(body, start) / (2 * Math.sin(Math.abs(body.heading - start.heading) / 2)), 25, 2, 'turn radius')
      near(body.roll * steer * 180 / Math.PI, 22, 1, 'inward bank')
      assert.ok(Math.abs(body.roll) <= 22 * Math.PI / 180 + 1e-8)
    }
    body.place(water.x, water.z, 0)
    body.vx = 6
    run(sim, .25, {})
    assert.ok(body.vx > 1 && body.vx < 4, 'side slip fades progressively')
    run(sim, .75, {})
    assert.ok(Math.abs(body.vx) < .3, 'side slip has mostly died after one second')
  })

  test(`${water.name}: rests at water level and keeps bobbing without drifting`, () => {
    const sim = launch(water), { body } = sim
    let high = -Infinity, low = Infinity, first = body.y
    run(sim, 40, null, 60, b => {
      high = Math.max(high, b.y); low = Math.min(low, b.y)
      near(b.vy, (b.y - first) * 60, 1e-10, 'vertical velocity')
      first = b.y
    })
    near(high, water.level + water.wave, water.wave * .13, 'wave crest')
    near(low, water.level - water.wave, water.wave * .13, 'wave trough')
    assert.equal(body.x, water.x)
    assert.equal(body.z, water.z)
    assert.equal(body.wake.strength, 0)
  })

  test(`${water.name}: 30, 60 and 144 fps agree on a 20 s course`, () => {
    const routes = [30, 60, 144].map(hz => {
      const sim = launch(water), positions = []
      for (const input of [
        { throttle: 1, boost: true },
        { throttle: .7, steer: .65 },
        { throttle: .55, steer: -.8 },
        { throttle: 0, steer: .2 },
      ]) {
        run(sim, 5, input, hz)
        positions.push({ ...sim.body })
      }
      return positions
    })
    for (const route of routes) for (const [i, pose] of route.entries()) {
      assert.ok(distance(pose, routes[1][i]) < .5)
      near(pose.heading, routes[1][i].heading, .01, 'heading')
      near(pose.y, routes[1][i].y, .01, 'heave')
    }
  })

  test(`${water.name}: shoals slow the boat and the shore stops it softly`, () => {
    const sim = launch(water), { body } = sim
    body.place(...water.shallow)
    assert.equal(body.x, water.shallow[0])
    assert.equal(body.z, water.shallow[1])
    assert.ok(depth(body.x, body.z) < 1)
    run(sim, 4, { throttle: 1 }, 60, b => assertAfloat(b, water.level))
    assert.ok(body.speed > .3 && body.speed < 6, `speed in the shallows: ${body.speed}`)

    body.place(...water.shore)
    const start = { x: body.x, z: body.z }
    let lastSpeed = 0, worstDrop = 0
    run(sim, 24, { throttle: 1 }, 60, b => {
      assertAfloat(b, water.level)
      worstDrop = Math.max(worstDrop, lastSpeed - b.airspeed)
      lastSpeed = b.airspeed
    })
    assert.ok(distance(body, start) > 90)
    assert.ok(body.airspeed < .2)
    assert.ok(worstDrop < 3, `loss in a single step: ${worstDrop} m/s`)
    assert.equal(body.health, 1)
  })

  test(`${water.name}: slides along a bank and backs out into deep water`, () => {
    const sim = launch(water), { body } = sim, [x, z] = water.shore
    body.place(x, z, water.oblique)
    const afloat = b => assertAfloat(b, water.level)
    run(sim, 18, { throttle: 1 }, 60, afloat)
    const contact = { x: body.x, z: body.z }
    assert.ok(body.airspeed < 1.3, 'the boat has reached the bank')
    assert.ok(depth(body.x, body.z) < 1.6)
    run(sim, 8, { throttle: 1 }, 60, afloat)
    assert.ok(distance(body, contact) > 2, 'oblique motion continues along the bank')
    near(depth(body.x, body.z), depth(contact.x, contact.z), .32, 'stays near the shore')
    const turnBack = depth(body.x, body.z)
    run(sim, 9, { throttle: -1 }, 60, afloat)
    assert.ok(depth(body.x, body.z) > turnBack + .4)
    near(body.speed, -4, .15, 'reverse out speed')
  })

  test(`${water.name}: pier and boat collisions push back, emit impacts and damage the hull`, () => {
    for (const target of ['pier', 'boat']) {
      const colliders = createColliders(), events = []
      const sim = launch(water, { colliders, emit: (type, data) => events.push({ type, ...data }) }), { body } = sim
      const { x, y, z } = body
      colliders.addBox({ x: x + 14, z, hx: 1, hz: 3, minY: y + 3, maxY: y + 6, tag: 'overhead' })
      const shape = colliders.addBox({
        x: x + 23, z, hx: target === 'boat' ? 1.3 : .45, hz: target === 'boat' ? 4.6 : 3,
        minY: y - .55, maxY: y + .2, tag: target,
      })
      for (let i = 0; i < 300 && !events.length; i++) sim.step(1 / 60, { throttle: 1 })
      assert.equal(events.length, 1)
      const hit = events[0]
      assert.equal(hit.type, 'impact')
      assert.equal(hit.kind, 'static')
      assert.equal(hit.body, body)
      assert.equal(hit.other, shape)
      assert.ok(hit.nx < -.95 && hit.speed > 5 && hit.x > x + 20)
      assert.ok(body.vx < 0, 'the hull bounced back from the obstacle')
      assert.ok(body.x + body.hl <= shape.x - shape.hx + .001)
      assert.ok(body.damage > .01 && body.damage < .15)
      assert.equal(body.crashed, false)
      assertAfloat(body, water.level)
      run(sim, 2, { throttle: 1 })
      assert.equal(events.length, 1, 'slow pressure against the obstacle does not register as more impacts')
      body.repair()
      assert.equal(body.health, 1)
      assert.equal(body.damage, 0)
    }
  })
}

test('boat body can be placed, posed and recovered through the vehicle hooks', () => {
  const events = [], colliders = createColliders()
  const sim = launch(waters[0], { colliders, emit: type => events.push(type) }), { body } = sim
  const { x, y, z } = body
  assert.equal(body.kind, 'boat')
  assert.ok(body.mass > 0 && body.hl === 4.6 && body.hw === 1.3 && body.height > 0)
  assert.equal(map.waterAt(0, -400), null)
  body.place(0, -400)
  assert.deepEqual([body.x, body.y, body.z], [x, y, z])
  assert.equal(map.waterAt(0, 0), map.lake.y)
  assert.ok(depth(0, 0) < 0)
  body.place(0, 0)
  assert.deepEqual([body.x, body.y, body.z], [x, y, z])

  colliders.addBox({ x: x + 19, z, hx: .6, hz: 4, minY: y - 1, maxY: y + 1 })
  body.health = .03
  run(sim, 4, { throttle: 1 })
  assert.equal(body.crashed, true)
  assert.equal(body.health, 0)
  assert.deepEqual(events, ['impact', 'crashed'])
  body.repair()
  assert.equal(body.crashed, false)
  assert.equal(body.health, 1)
  assert.equal(body.speed, 0)
  assert.equal(body.wake.strength, 0)

  const model = createBoatModel(THREE)
  body.model = model.group
  body.place(x, z, east)
  run(sim, 2, { throttle: 1, steer: .35 })
  body.applyToModel()
  assert.deepEqual(model.group.position.toArray(), [body.x, body.y, body.z])
  assert.deepEqual(model.group.rotation.toArray(), [body.pitch, -body.heading, -body.roll, 'YXZ'])
  assert.ok(model.wheel.rotation.z < 0)
  model.dispose()
})

test('model has a centered waterline, raked glass, navigation lights and six merged batches', () => {
  const { group, wheel, setLights, dispose } = createBoatModel(THREE)
  const meshes = []
  group.traverse(node => { if (node.isMesh) meshes.push(node) })
  const bounds = new THREE.Box3().setFromObject(group), size = bounds.getSize(new THREE.Vector3())
  near(size.z, 9.2, .005, 'length')
  near(size.x, 2.6, .005, 'beam')
  assert.deepEqual(group.position.toArray(), [0, 0, 0])
  near(bounds.min.z, -4.6, .005, 'north-facing bow')
  near(bounds.max.z, 4.6, .005, 'stern')
  assert.ok(bounds.min.y < -.65 && bounds.max.y > 1.2)
  assert.ok(meshes.length <= 6)
  assert.equal(new Set(meshes.map(mesh => mesh.material)).size, meshes.length)
  assert.equal(wheel.parent, group)
  assert.equal(wheel.children.length, 1)
  const glass = meshes.find(mesh => mesh.material.transparent)
  assert.ok(glass)
  const glassPositions = glass.geometry.attributes.position
  const upperZ = [], lowerZ = []
  for (let i = 0; i < glassPositions.count; i++) {
    if (Math.abs(glassPositions.getX(i)) > .1) continue
    if (glassPositions.getY(i) > 1.2) upperZ.push(glassPositions.getZ(i))
    else lowerZ.push(glassPositions.getZ(i))
  }
  assert.ok(Math.min(...upperZ) > Math.max(...lowerZ) + .25)

  const nav = meshes.find(mesh => mesh.material.isMeshBasicMaterial)
  const { position, color } = nav.geometry.attributes
  let red = false, green = false, white = false
  for (let i = 0; i < position.count; i++) {
    const r = color.getX(i), g = color.getY(i), b = color.getZ(i)
    red ||= position.getX(i) < 0 && r > .9 && g < .1 && b < .1
    green ||= position.getX(i) > 0 && g > .7 && r < .1 && b < .2
    white ||= position.getZ(i) > 4 && r === 1 && g === 1 && b === 1
  }
  assert.ok(red && green && white)
  const dim = nav.material.color.r
  setLights(true)
  assert.ok(nav.material.color.r > dim)
  setLights(false)
  assert.equal(nav.material.color.r, dim)

  let released = 0
  for (const mesh of meshes) for (const resource of [mesh.geometry, mesh.material]) {
    resource.addEventListener('dispose', () => released++)
  }
  dispose()
  assert.equal(released, meshes.length * 2)
})

test('model triangles are finite and the loft is a closed, outward-facing shell', () => {
  const model = createBoatModel(THREE)
  const edges = new Map(), faces = new Set(), sections = new Set()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3()
  const normal = new THREE.Vector3(), n = new THREE.Vector3()
  const key = v => v.toArray().map(x => Math.round(x * 1e5)).join(',')
  let count = 0, volume = 0, lowerStripe = false, upperStripe = false
  model.group.traverse(mesh => {
    if (!mesh.isMesh) return
    const { position, normal: normals, color } = mesh.geometry.attributes, shell = mesh.geometry.userData.shellVertices
    for (const attr of [position, normals, color]) assert.ok(attr.array.every(Number.isFinite), mesh.name)
    for (let i = 0; i < position.count; i += 3) {
      count++
      a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1); c.fromBufferAttribute(position, i + 2)
      cross.subVectors(b, a).cross(n.subVectors(c, a))
      assert.ok(cross.lengthSq() > 1e-16, `degenerate triangle in ${mesh.name}`)
      normal.fromBufferAttribute(normals, i).add(n.fromBufferAttribute(normals, i + 1)).add(n.fromBufferAttribute(normals, i + 2))
      assert.ok(normal.dot(cross) > 0, `normal points into ${mesh.name}`)
      if (i >= shell) continue
      volume += a.dot(n.crossVectors(b, c)) / 6
      const vertices = [key(a), key(b), key(c)]
      const face = [...vertices].sort().join(';')
      assert.ok(!faces.has(face), 'overlapping shell triangles')
      faces.add(face)
      for (let j = 0; j < 3; j++) {
        const [u, v] = [vertices[j], vertices[(j + 1) % 3]]
        const edge = u < v ? `${u};${v}` : `${v};${u}`
        const uses = edges.get(edge) ?? [0, 0]
        uses[0]++; uses[1] += u < v ? 1 : -1
        edges.set(edge, uses)
      }
      for (const [j, p] of [a, b, c].entries()) {
        if (Math.abs(p.x) > 1 && p.y > .5) sections.add(Math.round(p.z * 100))
        const blue = color.getX(i + j) < .02 && color.getZ(i + j) > .04
        if (blue && Math.abs(p.x) > 1 && Math.abs(p.z) < 1) {
          lowerStripe ||= p.y < 0 && p.y > -.06
          upperStripe ||= p.y > 0 && p.y < .06
        }
      }
    }
  })
  assert.ok(count > 0 && count < 14000, `${count} triangles`)
  assert.ok(sections.size >= 9, 'hull has at least nine distinct cross-sections')
  assert.ok(lowerStripe && upperStripe, 'waterline stripe straddles the origin height')
  for (const [edge, uses] of edges) assert.deepEqual(uses, [2, 0], `open edge or inconsistent winding: ${edge}`)
  assert.ok(volume > 5, `the shell encloses an outward-facing volume: ${volume} m³`)
  model.dispose()
})
