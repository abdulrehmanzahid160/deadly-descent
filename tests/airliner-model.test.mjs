import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { loadAirframe as loadAirliner } from '../src/open/aircraft/model-airliner.js'
import { loadAirframe as loadBizjet } from '../src/open/aircraft/model-bizjet.js'

const names = ['hull', 'glass', 'fittings', 'stairs', 'struts', 'wheelL', 'wheelR', 'wheelN', 'elevator', 'flapL', 'flapR']
const models = {
  airliner: { load: loadAirliner, maxBytes: 2_800_000, maxFaces: 70_000, maxTexture: 2048 },
  bizjet: { load: loadBizjet, maxBytes: 1_800_000, maxFaces: 50_000, maxTexture: 1024 },
}

function webpSize(data) {
  assert.equal(data.toString('ascii', 0, 4), 'RIFF')
  assert.equal(data.toString('ascii', 8, 12), 'WEBP')
  switch (data.toString('ascii', 12, 16)) {
    case 'VP8X': return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1]
    case 'VP8 ': return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff]
    case 'VP8L': {
      const bits = data.readUInt32LE(21)
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]
    }
    default: assert.fail('Unknown WebP header')
  }
}

function inspectGLB(bytes, limits) {
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  assert.ok(bytes.length <= limits.maxBytes)
  const end = 20 + bytes.readUInt32LE(12)
  const json = JSON.parse(bytes.toString('utf8', 20, end))
  const meshes = json.meshes.flatMap(mesh => mesh.primitives)
  const triangles = meshes.reduce((sum, mesh) => sum + json.accessors[mesh.indices].count / 3, 0)
  assert.ok(triangles <= limits.maxFaces)
  for (const name of names) assert.ok(json.nodes.some(node => node.name === name), name)
  for (const image of json.images) {
    assert.equal(image.mimeType, 'image/webp')
    const { byteOffset = 0, byteLength } = json.bufferViews[image.bufferView]
    const first = end + 8 + byteOffset
    const [w, h] = webpSize(bytes.subarray(first, first + byteLength))
    assert.ok(w <= limits.maxTexture && h <= limits.maxTexture, 'Texture exceeds resolution budget')
  }
  return triangles
}

function visibleMeshCount(root) {
  let count = 0
  root.traverseVisible(object => { if (object.isMesh) count++ })
  return count
}

for (const [type, limits] of Object.entries(models)) {
  test(type + ' GLB, cockpit sightlines, and motion', async t => {
    const bytes = await readFile(new URL('../public/models/aircraft/' + type + '.glb', import.meta.url))
    const triangles = inspectGLB(bytes, limits)
    const originalFetch = globalThis.fetch
    t.mock.method(globalThis, 'fetch', (request, options) => {
      const address = request instanceof Request ? request.url : request
      if (address === 'https://aircraft.test/models/aircraft/' + type + '.glb') return Promise.resolve(new Response(bytes))
      return originalFetch(request, options)
    })
    // GLTFLoader uses browser image decode and progress hooks. Keep the actual asset parse and geometry in Node.
    const originals = Object.fromEntries(['self', 'createImageBitmap', 'ProgressEvent', 'Request'].map(name => [name, globalThis[name]]))
    globalThis.self = globalThis
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} })
    globalThis.ProgressEvent ??= class {}
    globalThis.Request = class extends originals.Request {
      constructor(input, ...args) {
        super(typeof input === 'string' && input.startsWith('/') ? 'https://aircraft.test' + input : input, ...args)
      }
    }
    const [frame, clone] = await Promise.all([limits.load(), limits.load()]).finally(() => Object.assign(globalThis, originals))
    const { root, dims, gear, seat, cabin, animate } = frame
    const part = name => root.getObjectByName(name)
    root.updateMatrixWorld(true)
    assert.notEqual(root, clone.root)
    assert.equal(part('hull').geometry, clone.root.getObjectByName('hull').geometry)
    assert.equal(part('hull').material, clone.root.getObjectByName('hull').material)
    assert.equal(part('movingPaint').geometry, clone.root.getObjectByName('movingPaint').geometry)
    assert.notEqual(part('wheelL'), clone.root.getObjectByName('wheelL'))

    const limits3D = new Box3().setFromObject(part('hull'), true)
    for (const eye of [seat, cabin]) {
      const origin = new Vector3(eye.x, eye.y, eye.z)
      assert.ok(limits3D.containsPoint(origin))
      assert.ok(Math.abs(eye.x) < dims.halfWidth && eye.y > gear.radius)
      for (const side of [-1, 1]) {
        const outside = origin.clone().add(new Vector3(5 * side, 0, 0))
        const inward = new Raycaster(outside, new Vector3(-side, 0, 0), 0, 5)
        assert.ok(inward.intersectObjects([part('hull'), part('glass')], false).length, 'Eye lies between the two sides of the hull')
      }
    }
    const eye = new Vector3(seat.x, seat.y, seat.z)
    for (const dip of [.035, .125]) {
      const ahead = new Raycaster(eye, new Vector3(0, -dip, -1).normalize(), 0, 14)
      assert.ok(ahead.intersectObject(part('glass'), false).length, 'Runway ray passes through windscreen')
      assert.equal(ahead.intersectObjects([part('hull'), part('fittings'), part('cabinDetails')], false).length, 0, 'Dashboard and frame leave the runway ray clear')
    }
    for (const name of ['wheelL', 'wheelR', 'wheelN']) {
      const { vertexStart, vertexCount } = part(name).userData
      const movingPaint = part('movingPaint'), vertex = new Vector3()
      let bottom = Infinity
      for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
        bottom = Math.min(bottom, movingPaint.getVertexPosition(i, vertex).y)
      }
      assert.ok(Math.abs(bottom) <= .0015, name + ' rests on ground')
    }

    const window = type === 'airliner' ? [3.65, 3.35] : [2.51, -1.04]
    const sideView = new Raycaster(new Vector3(-5, ...window), new Vector3(1, 0, 0), 0, 5)
    const glazing = sideView.intersectObjects([part('hull'), part('glass')], false)[0]
    assert.equal(glazing?.object, part('glass'), 'Passenger window opens directly onto the exterior')

    const camera = new PerspectiveCamera()
    const lod = part('interior')
    camera.position.set(0, 5, 46)
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.equal(lod.levels[0].object.visible, false)
    camera.position.copy(eye)
    camera.updateMatrixWorld()
    lod.update(camera)
    assert.equal(lod.levels[0].object.visible, true)

    assert.ok(visibleMeshCount(root) + frame.lights.length + 2 <= 14)
    const wheel = part('wheelL'), wheelY = wheel.position.y
    animate({ gearDown: 1, engine: .20, onGround: true, vz: -10, controls: { roll: .3, pitch: .2, rudder: .5 } }, .1)
    assert.notEqual(wheel.rotation.x, 0)
    assert.notEqual(part('flapL').quaternion.x, part('flapR').quaternion.x)
    assert.notEqual(part('elevator').quaternion.x, 0)
    assert.notEqual(part('wheelN').rotation.y, 0)
    animate({ gearDown: 0, engine: 1, throttle: .9, onGround: false }, 1)
    assert.ok(wheel.position.y > wheelY + 1)
    assert.equal(wheel.visible, false)
    assert.equal(clone.root.getObjectByName('wheelL').position.y, wheelY)
    root.updateMatrixWorld(true)
    const movingPaint = part('movingPaint')
    const { vertexStart, vertexCount } = wheel.userData
    const a = movingPaint.getVertexPosition(vertexStart, new Vector3())
    const b = movingPaint.getVertexPosition(vertexStart + vertexCount - 1, new Vector3())
    assert.ok(a.distanceTo(b) < .00001, 'Retracted wheel is hidden in the combined draw')
    assert.equal(part('stairs').visible, false)
    assert.ok(Math.abs(part('boardingDoor').rotation.y) < .02)
    assert.equal(part('engineGlow').visible, true)
    assert.ok(visibleMeshCount(root) + frame.lights.length + 2 <= 14)
    animate({ gearDown: 1, engine: 0, onGround: true }, 1)
    assert.equal(wheel.position.y, wheelY)
    assert.equal(part('stairs').visible, true)
    assert.ok(part('boardingDoor').rotation.y < -1.4)
    const cabinFaces = ['cabinDetails', 'cabinLighting', 'engineGlow'].reduce(
      (sum, name) => sum + part(name).geometry.index.count / 3, 0)
    const doorFaces = part('boardingDoor').children[0].geometry.index.count / 3
    assert.ok(triangles + cabinFaces + doorFaces <= limits.maxFaces)
    t.diagnostic(bytes.length + ' bytes, ' + triangles + ' GLB triangles, ' +
      (cabinFaces + doorFaces) + ' procedural triangles, ' + visibleMeshCount(root) + ' parked meshes')
  })
}
