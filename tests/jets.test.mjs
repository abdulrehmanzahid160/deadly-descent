import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Raycaster, Vector3 } from 'three'
import { createWorldMap } from '../src/open/core/worldMap.js'
import { createColliders } from '../src/open/core/colliders.js'
import { AIRPORT, HOME_AIRFIELD, PLAY_LIMIT } from '../src/open/core/mapData.js'
import { seeded, wrapAngle } from '../src/open/core/noise.js'
import { createJetSim } from '../src/open/aircraft/jet-sim.js'
import { JET_TYPES } from '../src/open/aircraft/jet-types.js'
import { createJet } from '../src/open/aircraft/jets.js'
import { loadAirframe as loadFighter } from '../src/open/aircraft/model-fighter.js'
import { loadAirframe as loadTurboprop } from '../src/open/aircraft/model-turboprop.js'

const map = createWorldMap(), dt = 1 / 60
const mock = {
  dims: { length: 14, span: 12, height: 4, halfWidth: 1, noseZ: -9, tailZ: 5, wingZ: 0, wingY: 1.8 },
  gear: { noseZ: -6, mainZ: 0, track: 1.6, radius: .34 },
}

function setup(spec) {
  const events = []
  const jet = createJetSim(spec, mock, { map, colliders: createColliders(), emit: type => events.push(type) })
  return { jet, events }
}

function run(jet, seconds, input, stop = () => false) {
  for (let i = 0; i < seconds * 60; i++) {
    jet.update(dt, typeof input === 'function' ? input(jet) : input)
    if (stop(jet)) return true
  }
  return false
}

function airborne(jet, x, y, z, heading, speed, throttle = 1, slope = 0) {
  jet.place(x, z, heading)
  Object.assign(jet, { y, throttle, engine: 1, vx: speed * Math.sin(heading), vz: -speed * Math.cos(heading), vy: speed * slope })
}

const takeoffLimits = { fighter: 330, turboprop: 260, bizjet: 380, airliner: 600 }

for (const spec of Object.values(JET_TYPES)) {
  const { type, rotate, topSpeed } = spec
  test(`${type} takes off, climbs and lands on its runways`, () => {
    for (const field of type === 'airliner' ? [AIRPORT] : [HOME_AIRFIELD, AIRPORT]) {
      const { jet } = setup(spec)
      const { runway } = field
      const start = runway.x - runway.length / 2, end = start + runway.length, x = start + 18
      jet.place(x, runway.z, Math.PI / 2)
      assert.ok(run(jet, 30, { throttle: 1, pitch: .7 }, p => !p.onGround), 'lifts off')
      const takeoff = jet.x - x, takeoffY = jet.y
      assert.ok(takeoff < takeoffLimits[type] && jet.x < end, `take-off ${takeoff.toFixed(1)} m`)
      assert.ok(run(jet, 14, { throttle: 1, pitch: .38 }, p => p.y > takeoffY + 65 && p.gearDown < .05 && !p.crashed), 'climbs and retracts gear')

      const speed = rotate * 1.11, y0 = map.heightAt(start + 75, runway.z)
      airborne(jet, start - 135, y0 + 12, runway.z, Math.PI / 2, speed, .27, -.055)
      jet.gearDown = 0
      assert.ok(run(jet, 14, p => {
        const target = y0 + Math.max(0, start + 85 - p.x) * .055
        return {
          throttle: (speed - p.airspeed) * .32,
          pitch: p.x > start + 20 ? -.14 : (target - p.y) * .085 - .055 / spec.pull - p.verticalSpeed * .029,
        }
      }, p => p.onGround || p.crashed), 'touches down')
      assert.ok(!jet.crashed && jet.health > .99 && jet.x >= start && jet.x < end && jet.gearDown > .95, `healthy touchdown on runway (x ${jet.x.toFixed(1)}, limits ${start}..${end}, health ${jet.health.toFixed(2)}, gear ${jet.gearDown.toFixed(2)})`)
      const touch = jet.x
      assert.ok(run(jet, 20, { throttle: -1, brake: 1 }, p => p.canExit), 'stops')
      const landing = jet.x - touch
      assert.ok(landing < takeoff + 80 && jet.x < end, `landing ${landing.toFixed(1)} m`)
      console.log(`# ${type} ${runway.length} m runway: take-off ${takeoff.toFixed(0)} m, landing ${landing.toFixed(0)} m`)
    }
  })

  test(`${type} turns, recovers from a stall and respects the map edge at cruise speed`, () => {
    const { jet, events } = setup(spec)
    airborne(jet, -450, 640, 350, 0, rotate * 1.8)
    assert.ok(run(jet, 13, { roll: 1 }, p => p.heading > Math.PI / 2 && !p.crashed), 'turns 90 degrees')
    assert.ok(jet.roll > spec.bank * .83 && Math.abs(jet.y - 640) < 35)
    assert.ok(run(jet, 5, {}, p => Math.abs(p.roll) < .05), 'levels out')

    airborne(jet, -200, 680, 250, 0, rotate * .68, 0)
    assert.ok(run(jet, 2, { pitch: 1 }, p => p.stall > .8), 'warns of stall')
    assert.ok(run(jet, 13, { throttle: 1 }, p => p.stall < .1 && p.airspeed > rotate && !p.crashed), 'recovers')

    airborne(jet, 1180, 850, 1180, 2.37, topSpeed)
    let far = 0
    run(jet, 21, p => {
      far = Math.max(far, Math.abs(p.x), Math.abs(p.z))
      return {}
    })
    assert.ok(far > 1500 && far < PLAY_LIMIT && !jet.crashed, `edge reached ${far.toFixed(1)} m`)
    assert.ok(events.includes('toast'))
    assert.ok(Math.abs(jet.airspeed - topSpeed) < topSpeed * .035)

    airborne(jet, -550, 900, 540, 0, topSpeed * .8)
    run(jet, 15, { throttle: 1, pitch: 1 })
    assert.ok(jet.y > 970 && jet.y < 1012 && !jet.crashed, `ceiling at ${jet.y.toFixed(1)} m`)
  })

  test(`${type} hits terrain and keeps invalid or random input finite`, () => {
    const { jet, events } = setup(spec)
    airborne(jet, -270, 115, -850, 0, rotate * 1.75)
    assert.ok(run(jet, 12, { pitch: -.22 }, p => p.crashed), 'hillside collision')
    assert.ok(events.includes('crashed'))
    jet.repair()
    assert.ok(jet.health === 1 && !jet.crashed)

    const rand = seeded(35), odd = [NaN, Infinity, -Infinity, undefined, -8, 8]
    const pick = () => rand() < .2 ? odd[Math.floor(rand() * odd.length)] : rand() * 2 - 1
    for (let trial = 0; trial < 4; trial++) {
      airborne(jet, (rand() - .5) * 3400, 310 + rand() * 510, (rand() - .5) * 3400, rand() * 6, rand() * topSpeed)
      for (let i = 0; i < 650; i++) {
        jet.update(rand() < .03 ? NaN : rand() * .12, rand() < .05 ? null : { throttle: pick(), pitch: pick(), roll: pick(), rudder: pick(), brake: pick() })
        for (const name of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'heading', 'pitch', 'roll', 'yawRate', 'engine', 'throttle', 'stall', 'airspeed', 'altitude', 'health', 'gearDown']) {
          assert.ok(Number.isFinite(jet[name]), name)
        }
        assert.ok(Math.abs(jet.x) <= PLAY_LIMIT && Math.abs(jet.z) <= PLAY_LIMIT)
      }
    }
  })
}

test('fighter completes a loop under a sustained pull', () => {
  const { jet } = setup(JET_TYPES.fighter)
  airborne(jet, 0, 380, 450, 0, 155)
  let inverted = false
  assert.ok(run(jet, 15, p => {
    inverted ||= Math.abs(p.roll) > 2.8
    return { pitch: 1 }
  }, p => inverted && Math.abs(p.roll) < .2 && p.pitch > -.15 && !p.crashed))
})

test('fighter and turboprop GLBs load through the game and retain independent moving parts', async t => {
  const originalRequest = globalThis.Request, originalFetch = globalThis.fetch
  const mock = {
    self: globalThis,
    createImageBitmap: async () => ({ width: 1, height: 1, close() {} }),
    ProgressEvent: class {},
    Request: class extends originalRequest {
      constructor(input, ...args) {
        super(typeof input === 'string' && input.startsWith('/') ? `https://aircraft.test${input}` : input, ...args)
      }
    },
    document: { createElement: () => ({ getContext: () => new Proxy({}, {
      get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {},
    }) }) },
  }
  const originals = Object.fromEntries(Object.keys(mock).map(name => [name, globalThis[name]]))
  t.after(() => Object.assign(globalThis, originals))
  Object.assign(globalThis, mock)
  const models = { fighter: [loadFighter, 1_000_000, 25_000], turboprop: [loadTurboprop, 1_200_000, 35_000] }
  const files = new Map()
  t.mock.method(globalThis, 'fetch', (request, options) => {
    const contents = files.get(request instanceof Request ? request.url : request)
    return contents ? Promise.resolve(new Response(contents)) : originalFetch(request, options)
  })
  for (const [type, [load, maxBytes, maxTriangles]] of Object.entries(models)) {
    const file = `/models/aircraft/${type}.glb`
    const bytes = await readFile(new URL(`../public${file}`, import.meta.url))
    files.set(`https://aircraft.test${file}`, bytes)
    assert.ok(bytes.length <= maxBytes)
    const end = 20 + bytes.readUInt32LE(12)
    const json = JSON.parse(bytes.toString('utf8', 20, end))
    const triangles = json.meshes.flatMap(mesh => mesh.primitives).reduce((n, p) => n + json.accessors[p.indices].count / 3, 0)
    assert.ok(triangles <= maxTriangles)
    for (const image of json.images) {
      assert.equal(image.mimeType, 'image/webp')
      const { byteOffset = 0, byteLength } = json.bufferViews[image.bufferView]
      const from = end + 8 + byteOffset
      const webp = bytes.subarray(from, from + byteLength)
      const kind = webp.toString('ascii', 12, 16)
      assert.equal(webp.toString('ascii', 8, 12), 'WEBP')
      const size = kind === 'VP8X' ? [webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1] :
        [webp.readUInt16LE(26) & 0x3fff, webp.readUInt16LE(28) & 0x3fff]
      assert.ok(['VP8 ', 'VP8X'].includes(kind) && size.every(n => n > 0 && n <= 1024))
    }
    const [frame, other, jet] = await Promise.all([load(), load(), createJet(type, { map, colliders: createColliders() })])
    const part = name => frame.root.getObjectByName(name)
    const copy = name => other.root.getObjectByName(name)
    assert.notEqual(frame.root, other.root)
    for (const name of ['shell', 'landingGear', 'flightControls']) {
      assert.equal(part(name).geometry, copy(name).geometry)
      assert.equal(part(name).material, copy(name).material)
    }
    frame.root.updateMatrixWorld(true)
    assert.ok(Math.abs(new Box3().setFromObject(part('landingGear'), true).min.y) < .009)
    const eye = new Vector3(frame.seat.x, frame.seat.y, frame.seat.z)
    const runway = new Raycaster(eye, new Vector3(0, -.05, -1).normalize(), 0, 12)
    assert.ok(runway.intersectObject(part('glass')).length, `${type}: runway ray passes through glass`)
    assert.equal(runway.intersectObjects([part('shell'), part('cabin')]).length, 0, `${type}: runway ray clears the fuselage and panel`)
    const wheel = part('wheelLJoint'), aileron = part('aileronLJoint'), parked = wheel.position.y
    frame.animate({ controls: { pitch: .2, roll: .4, rudder: .15 }, engine: 1, throttle: 1, gearDown: 1, onGround: true, heading: 0, vx: 0, vz: -15 }, .1)
    assert.notEqual(wheel.rotation.x, 0)
    assert.notEqual(aileron.quaternion.x, 0)
    frame.animate({ controls: { pitch: 0, roll: 0, rudder: 0 }, engine: 1, throttle: 1, gearDown: 0, onGround: false }, 1)
    assert.ok(wheel.position.y > parked + 1)
    assert.equal(copy('wheelLJoint').position.y, parked)
    assert.equal(jet.type, type)
    assert.ok(jet.model.isGroup)
    jet.place(HOME_AIRFIELD.runway.x, HOME_AIRFIELD.runway.z, HOME_AIRFIELD.runway.heading)
    run(jet, 2, { throttle: 1 })
    jet.setNight(1)
    jet.applyToModel()
    let draws = 0
    jet.model.traverseVisible(object => { draws += Number(object.isMesh || object.isSprite || false) + Number(object.castShadow) })
    assert.ok(draws <= 14, `${type}: ${draws} draw calls with lights, prop blur and shadow`)
    t.diagnostic(`${type}: ${bytes.length} bytes, ${triangles} GLB triangles, ${draws} draws in the lit taxi pose`)
  }
})
