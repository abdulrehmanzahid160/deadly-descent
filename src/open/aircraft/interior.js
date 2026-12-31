import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { cabin as cabinLOD, kit, lacquer } from './dress.js'

const white = new THREE.Color()
const unit = new THREE.Vector3(1, 0, 0)

function batch(name, material) {
  const parts = []
  function add(geometry, color, x, y, z, tilt) {
    geometry.rotateX(tilt).translate(x, y, z)
    white.set(color)
    const count = geometry.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) white.toArray(colors, i * 3)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(geometry)
  }
  return {
    box(x, y, z, w, h, d, color, tilt = 0) {
      add(new THREE.BoxGeometry(w, h, d), color, x, y, z, tilt)
    },
    tube(x, y, z, radius, thickness, color, tilt = 0) {
      add(new THREE.TorusGeometry(radius, thickness, 6, 14), color, x, y, z, tilt)
    },
    mesh() {
      const geometry = mergeGeometries(parts)
      for (const part of parts) part.dispose()
      const mesh = new THREE.Mesh(geometry, material)
      mesh.name = name
      return mesh
    },
  }
}

function instrument(panel, x, y, z, width, height, i) {
  const box = panel.box
  const terrain = i % 3 !== 1
  box(x, y, z, width, height, .008, 0x0a1a21)
  if (terrain) {
    box(x - width * .09, y + height * .18, z + .005, width * .64, height * .33, .003, 0x2876c4)
    box(x - width * .09, y - height * .12, z + .005, width * .64, height * .26, .003, 0x936440)
    box(x - width * .09, y + height * .015, z + .007, width * .64, .005, .003, 0xc4e5ec)
    box(x - width * .09, y - height * .035, z + .008, width * .26, .005, .003, 0xffd16e)
  }
  for (let j = 0; j < 5; j++) {
    box(x + width * .37, y + (j - 2) * height * .13, z + .006, width * .14, .004, .003, 0x83e2cb)
    if (!terrain) box(x - width * (.28 - j * .115), y - height * (.3 - j * .13), z + .006, width * .10, height * (.25 + j * .115), .003, 0x42bda3)
  }
}

function cockpit(fittings, lit, air) {
  const z = air ? -12.41 : -8.08
  const y = air ? 3.595 : 2.22
  const panelX = air ? .47 : .43
  const floor = air ? 2.80 : 1.44
  for (const side of [-1, 1]) {
    const x = side * panelX
    const span = air ? .58 : .46
    fittings.box(x, y - .018, z - .01, span, .19, .085, 0x252e35)
    for (let i = -1; i <= 1; i++) instrument(lit, x + i * span * .31, y - .015, z + .037, span * .275, .133, i + 1)
    const wheelZ = z + .29
    fittings.box(x, y - .30, wheelZ - .105, .044, .38, .085, 0x252d31, -.21)
    fittings.box(x, y - .158, wheelZ, .28, .048, .047, 0x242a30)
    fittings.box(x - .13, y - .123, wheelZ, .048, .143, .049, 0x242a30)
    fittings.box(x + .13, y - .123, wheelZ, .048, .143, .049, 0x242a30)
    const chairZ = z + (air ? .70 : .78)
    fittings.box(x, floor + .23, chairZ, .43, .16, .42, 0x3c4a51)
    fittings.box(x, floor + .46, chairZ + .18, .43, .56, .105, 0x3c4a51, .10)
    fittings.box(x, floor + .76, chairZ + .20, .22, .13, .095, 0x55646b, .10)
  }
  for (let i = -1; i <= 1; i++) {
    fittings.box(i * .037, y - .32, z + .36, .020, .10, .020, 0x646b6d, -.32)
    fittings.box(i * .037, y - .27, z + .33, .032, .032, .047, 0x34383b)
  }
}

function airlineCabin(fittings, lit) {
  const floor = 2.86
  fittings.box(0, floor - .025, -.28, .69, .042, 14.40, 0x394d56)
  for (const side of [-1, 1]) {
    fittings.box(side * 1.48, 3.18, -.30, .09, .33, 14.34, 0xb5bdbe)
    fittings.box(side * .91, 4.60, -.29, .67, .30, 14.26, 0xe3dfd5)
    for (let row = 0; row < 17; row++) {
      const z = -7.25 + row * .84
      fittings.box(side * .58, 4.59, z, .018, .225, .809, 0xf0ede5)
      fittings.box(side * .564, 4.565, z, .015, .018, .18, 0x727d7d)
      lit.box(side * .52, 4.46, z, .039, .016, .797, 0xffe3b4)
    }
    fittings.box(side * 1.14, 3.575, -8.14, .86, 1.45, .11, 0xdfded6)
    fittings.box(side * 1.0, 4.485, -8.14, .58, .37, .11, 0xdfded6)
    fittings.box(side * 1.29, 3.27, -8.62, .57, .82, .80, 0x889699)
    fittings.box(side * 1.28, 3.69, -8.62, .57, .073, .82, 0xa9b3b1)
    fittings.box(side * 1.0, 4.17, -8.58, .42, .42, .70, 0xb6c1bf)
  }
  fittings.box(0, 3.83, -10.71, .73, 1.89, .09, 0x92a2a2)
  fittings.box(.27, 3.75, -10.655, .11, .022, .021, 0x43555b)
  lit.box(0, 4.71, -10.65, .22, .065, .021, 0x76e4aa)
}

function falconCabin(fittings, lit) {
  fittings.box(0, 1.686, -3.14, .42, .031, 5.90, 0x5a4b43)
  for (const side of [-1, 1]) {
    fittings.box(side * .785, 1.85, -2.67, .29, .10, 4.45, 0x674533)
    lit.box(side * .51, 2.85, -3.01, .031, .017, 5.00, 0xffdca8)
    for (const z of [-4.52, -3.42]) {
      fittings.box(side * .79, 2.16, z, .30, .05, .50, 0x7a4931)
      fittings.box(side * .79, 2.188, z, .27, .012, .47, 0xb17f50)
      fittings.box(side * .846, 1.95, z, .045, .40, .045, 0x6a625c)
      fittings.tube(side * .83, 2.197, z, .038, .008, 0xc8bba8, Math.PI / 2)
    }
  }
  for (const z of [-1.33, -1.85, -2.37]) fittings.box(-.57, 2.15, z, .07, .24, .32, 0xebdbc1, -.16)
  fittings.box(0, 2.33, -5.95, .58, 1.34, .065, 0x7a543c)
  fittings.box(.20, 2.38, -5.91, .085, .025, .015, 0xbca683)
}

export function buildJetInterior(air) {
  const surfaces = batch('cabinDetails', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .68 }))
  const lit = batch('cabinLighting', new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }))
  cockpit(surfaces, lit, air)
  if (air) airlineCabin(surfaces, lit)
  else falconCabin(surfaces, lit)
  return [surfaces.mesh(), lit.mesh()]
}

function engineGlow(air) {
  const rings = batch('engineGlow', new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }))
  for (const side of [-1, 1]) {
    rings.tube(side * (air ? 5.03 : 1.50), air ? 1.66 : 2.36, air ? 1.68 : 3.27,
      air ? .38 : .185, air ? .035 : .02, 0xe68d45)
  }
  if (!air) rings.tube(0, 2.46, 7.17, .16, .02, 0xe68d45)
  const glow = rings.mesh()
  glow.visible = false
  return glow
}

/** Takes loose pieces out of a mesh: test(box) picks them by their bounds. Returns them as a mesh of their own, or null. */
function takePieces(mesh, test) {
  const { geometry, matrixWorld } = mesh, { position } = geometry.attributes, index = [...geometry.index.array], parent = Int32Array.from({ length: position.count }, (_, i) => i), seen = new Map(), points = [], boxes = new Map()
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  for (let i = 0; i < position.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrixWorld), key = p.toArray().map(v => Math.round(v * 500)).join(); points.push(p)
    if (seen.has(key)) parent[find(i)] = find(seen.get(key)); else seen.set(key, i)
  }
  for (let i = 0; i < index.length; i += 3) { parent[find(index[i])] = find(index[i + 1]); parent[find(index[i + 1])] = find(index[i + 2]) }
  for (const i of index) { const root = find(i); if (!boxes.has(root)) boxes.set(root, new THREE.Box3()); boxes.get(root).expandByPoint(points[i]) }
  const picked = new Set([...boxes].filter(([, box]) => test(box)).map(([root]) => root)), kept = [], taken = []
  for (let i = 0; i < index.length; i += 3) (picked.has(find(index[i])) ? taken : kept).push(index[i], index[i + 1], index[i + 2])
  if (!taken.length) return null
  const own = new THREE.BufferGeometry(), piece = new THREE.Mesh(own, mesh.material); for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute)
  own.setIndex(taken); geometry.setIndex(kept); piece.position.copy(mesh.position); piece.quaternion.copy(mesh.quaternion); piece.scale.copy(mesh.scale); piece.receiveShadow = true
  return piece
}

/** The airliner came with its door folded open against the body and the airstairs' joints as part of the hull. */
function tidyDoorway(root) {
  const hull = root.getObjectByName('hull'), leaf = box => box.min.x < -1.88 && box.max.x < -1.3 && box.min.y > 2.78 && box.max.y < 4.7 && box.min.z > -10.72 && box.max.z < -9.82 && box.max.z - box.min.z > .7
  for (const name of ['hull', 'fittings']) takePieces(root.getObjectByName(name), leaf)
  const bits = takePieces(hull, box => box.max.x < -.6 && box.min.x < -1.8 && box.max.y < 2.6 && box.min.z > -10 && box.max.z < -9)
  if (bits) { bits.name = 'stairBits'; bits.visible = false; hull.parent.add(bits) }
}

function boardingDoor(hull, air) {
  const door = panel(hull, 'boardingDoor', air
    ? { front: -9.93, back: -9.05, low: 2.80, high: 4.64, x: -1.65, color: y => y > .16 && y < .34 ? 0x287f80 : 0xedece7 }
    : { front: -6.45, back: -5.70, low: 1.64, high: 2.72, x: -.92, color: y => y > .32 && y < .48 ? 0x283f59 : 0xedece7 })
  if (!air) return door
  // The round window is part of the same mesh: a dark tint over the paint.
  const { front, back } = door.userData, [mesh] = door.children, port = new THREE.CircleGeometry(.105, 20).scale(1, 1.3, 1).rotateY(-Math.PI / 2).translate(door.userData.at(1.05) - .012, 1.05, (back - front) / 2), { count } = port.attributes.position, uv = mesh.geometry.attributes.uv, middle = Math.floor(uv.count / 2)
  port.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(.012), 3)); for (let i = 0; i < count; i++) port.attributes.uv.setXY(i, uv.getX(middle), uv.getY(middle))
  const whole = mergeGeometries([mesh.geometry, port]); mesh.geometry.dispose(); port.dispose(); mesh.geometry = whole
  return door
}

/** A piece of skin that closes an opening. Its curve is taken from the hull beside the opening. */
const clamp01 = v => Math.min(1, Math.max(0, v))
function panel(hull, name, { front, back, low, high, x: hinge, color, grab = .07 }) {
  const width = back - front, height = high - low
  const door = new THREE.Group()
  door.name = name
  door.position.set(hinge, low, front)
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 0, 5)
  const geometry = new THREE.PlaneGeometry(width, height, 3, 12)
  const vertices = geometry.attributes.position
  const colors = new Float32Array(vertices.count * 3), uv = geometry.attributes.uv, skin = []
  // Bridge the entry opening with the curve and the paint sampled on either side of the jamb.
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i) + height / 2, z = vertices.getX(i) + width / 2
    let x = 0, u = 0, v = 0, seen = 0
    const ends = []
    for (const edge of [front - grab, back + grab]) {
      ray.ray.origin.set(-5, low + y, edge)
      const hit = ray.intersectObject(hull, false)[0]
      const influence = edge < front ? 1 - z / width : z / width
      x += (hit?.point.x ?? door.position.x) * influence
      if (hit?.uv) { u += hit.uv.x * influence; v += hit.uv.y * influence; seen++; ends.push(hit.uv.clone()) }
    }
    uv.setXY(i, u, v); skin.push(seen === 2 && ends[0].distanceTo(ends[1]) < .2)
    vertices.setXYZ(i, x - door.position.x - .012 - .016 * Math.sin(Math.PI * clamp01(z / width)), y, z)
    white.set(color(y)).toArray(colors, i * 3)
  }
  geometry.computeVertexNormals()
  const painted = skin.every(Boolean)
  let paint
  geometry.setAttribute('color', new THREE.BufferAttribute(painted ? colors.fill(1) : colors, 3))
  if (painted) { paint = hull.material.clone(); paint.side = THREE.DoubleSide; paint.vertexColors = true } else {
    paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .32, clearcoat: .78 })
  }
  door.add(new THREE.Mesh(geometry, paint))
  door.userData = { front, back, at: y => { let best = 0, d = 9; for (let i = 0; i < vertices.count; i++) { const k = Math.abs(vertices.getY(i) - y); if (k < d) { d = k; best = vertices.getX(i) } } return best } }
  return door
}

/** The skin over the folded stairs is part of the door mesh, so that it costs no draw call of its own. It is only drawn while the stairs are away. */
function addHatch(door, hatch) {
  const [mesh] = door.children, [cover] = hatch.children, shift = hatch.position.clone().sub(door.position), count = mesh.geometry.index.count
  const geometry = mergeGeometries([mesh.geometry, cover.geometry.translate(shift.x, shift.y, shift.z)]); if (!geometry) throw new Error('The door and the stair cover do not match')
  mesh.geometry.dispose(); cover.geometry.dispose(); cover.material.dispose(); mesh.geometry = geometry; door.userData.faces = count
}
function showHatch(door, away) { const [mesh] = door.children; mesh.onBeforeRender = mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, away() ? Infinity : door.userData.faces) }

function batchMovingPaint(root, paint) {
  const names = ['wheelL', 'wheelR', 'wheelN', 'struts', 'flapL', 'flapR', 'elevator', 'stairs']
  const bones = [], geometries = []
  let vertexStart = 0
  for (const [i, name] of names.entries()) {
    const part = root.getObjectByName(name)
    part.updateMatrix()
    const geometry = part.geometry.clone()
    // glTF stores the positions and normals as normalized integers. Bake transforms in floats.
    for (const name of ['position', 'normal']) {
      const attribute = geometry.getAttribute(name)
      const values = new Float32Array(attribute.count * 3)
      for (let v = 0; v < attribute.count; v++) {
        values[v * 3] = attribute.getX(v)
        values[v * 3 + 1] = attribute.getY(v)
        values[v * 3 + 2] = attribute.getZ(v)
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(values, 3))
    }
    geometry.applyMatrix4(part.matrix)
    const count = geometry.attributes.position.count
    const indices = new Uint16Array(count * 4), weights = new Float32Array(count * 4)
    for (let v = 0; v < count; v++) {
      indices[v * 4] = i
      weights[v * 4] = 1
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4))
    const bone = new THREE.Bone()
    bone.name = name
    bone.position.copy(part.position)
    bone.userData = { vertexStart, vertexCount: count }
    vertexStart += count
    bones.push(bone)
    geometries.push(geometry)
    part.removeFromParent()
  }
  // Each vertex follows one rigid pivot. The paint can then be drawn in one pass.
  const mesh = new THREE.SkinnedMesh(mergeGeometries(geometries), paint)
  mesh.name = 'movingPaint'
  for (const geometry of geometries) geometry.dispose()
  mesh.add(...bones)
  root.add(mesh)
  mesh.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones))
  mesh.computeBoundingSphere()
  mesh.boundingSphere.radius += 2
  mesh.receiveShadow = true
}

function prepare(scene, air) {
  const root = new THREE.Group()
  root.add(...[...scene.children])
  let paint
  root.traverse(part => {
    if (!part.isMesh) return
    const { name } = part.material
    if (name === 'paint') {
      paint ??= lacquer(part.material, { clearcoat: .82 })
      part.material = paint
    }
    if (name === 'glass') part.material = new THREE.MeshPhysicalMaterial({
      name, color: 0x465962, roughness: .075, transparent: true, opacity: .18, depthWrite: false,
      side: THREE.DoubleSide, forceSinglePass: true,
    })
    if (name === 'fittings') {
      part.material.emissiveMap = part.material.map
      part.material.emissive.setScalar(.13)
    }
    part.receiveShadow = name === 'paint'
    part.castShadow = part.name === 'hull'
  })
  batchMovingPaint(root, paint)
  const interior = buildJetInterior(air)
  root.updateMatrixWorld(true)
  if (air) tidyDoorway(root)
  root.add(...interior, engineGlow(air), boardingDoor(root.getObjectByName('hull'), air))
  addHatch(root.getObjectByName('boardingDoor'), panel(root.getObjectByName('hull'), 'stairHatch', { ...(air ? { front: -10.0, back: -8.98, low: 2.06, high: 2.6, x: -1.5, grab: .35 } : { front: -6.41, back: -5.71, low: 1.3, high: 1.66, x: -.8 }), color: () => 0xedece7 }))
  cabinLOD(root, ['fittings', ...interior.map(part => part.name)], 45)
  return root
}

function assemblePassengerJet(template, type, layout) {
  const root = cloneSkeleton(template)
  const part = name => root.getObjectByName(name)
  const air = type === 'airliner'
  const wheels = ['wheelL', 'wheelR', 'wheelN'].map(part)
  const struts = part('struts')
  const elevator = part('elevator'), left = part('flapL'), right = part('flapR')
  const stairs = part('stairs'), glow = part('engineGlow')
  const door = part('boardingDoor'), bits = part('stairBits')
  if (door) showHatch(door, () => !stairs.visible)
  const lift = air ? 2.0 : 1.30
  const strutY = struts.position.y
  const wheelY = wheels.map(wheel => wheel.position.y)
  const leftHinge = new THREE.Vector3(1, -.08, air ? -.25 : -.31).normalize()
  const rightHinge = new THREE.Vector3(1, .08, air ? .25 : .31).normalize()
  const noseRadius = air ? .30 : .193
  let boarding = 1, mainSpin = 0, noseSpin = 0, flaps = 0
  door.rotation.y = air ? -1.71 : -1.47
  wheels[2].rotation.order = 'YXZ'
  function animate(body, dt) {
    const c = body.controls ?? body
    const gear = THREE.MathUtils.clamp(body.gearDown ?? 1, 0, 1)
    const up = (1 - gear) * lift
    const speed = body.airspeed ?? 0
    const targetFlaps = c.flaps ?? body.flaps ?? (body.onGround
      ? (speed > 8 && speed < 60 ? .32 : 0)
      : gear * THREE.MathUtils.smoothstep(92 - speed, 0, 28) * .50)
    flaps = THREE.MathUtils.lerp(flaps, targetFlaps, 1 - Math.exp(-Math.max(0, dt) * 3))
    const roll = c.roll ?? 0
    elevator.quaternion.setFromAxisAngle(unit, -(c.pitch ?? 0) * .27)
    left.quaternion.setFromAxisAngle(leftHinge, -(flaps * .48 + roll * .23))
    right.quaternion.setFromAxisAngle(rightHinge, -(flaps * .48 - roll * .23))
    if (body.onGround) {
      const forward = (body.vx ?? 0) * Math.sin(body.heading ?? 0) - (body.vz ?? 0) * Math.cos(body.heading ?? 0)
      mainSpin = (mainSpin - forward * dt / layout.gear.radius) % (Math.PI * 2)
      noseSpin = (noseSpin - forward * dt / noseRadius) % (Math.PI * 2)
    }
    struts.position.y = strutY + up
    struts.visible = gear > .025
    struts.scale.setScalar(Number(struts.visible))
    for (let i = 0; i < wheels.length; i++) {
      const wheel = wheels[i]
      wheel.position.y = wheelY[i] + up
      wheel.rotation.x = i === 2 ? noseSpin : mainSpin
      wheel.visible = gear > .025
      wheel.scale.setScalar(Number(wheel.visible))
    }
    wheels[2].rotation.y = body.onGround ? -(c.rudder ?? 0) * .31 : 0
    const open = (body.engine ?? 0) <= .05 && body.onGround !== false
    boarding = THREE.MathUtils.lerp(boarding, Number(open), 1 - Math.exp(-Math.max(0, dt) * 5))
    stairs.rotation.z = (1 - boarding) * (air ? 1.48 : 1.65)
    stairs.visible = boarding > .08
    stairs.scale.setScalar(Number(stairs.visible))
    door.rotation.y = -boarding * (air ? 1.71 : 1.47)
    if (bits) bits.visible = boarding > .9
    const power = THREE.MathUtils.clamp(body.throttle ?? 0, 0, 1)
    glow.visible = power > .25 && !stairs.visible
    glow.position.z = power * .052
  }
  return {
    root, dims: { ...layout.dims }, gear: { ...layout.gear }, seat: { ...layout.seat }, door: { ...layout.door },
    camera: { ...layout.camera }, cabin: { ...layout.cabin }, spinners: [], lights: layout.lights.map(light => [...light]),
    lamp: layout.lamp, animate,
  }
}

export async function loadPassengerJet(type, layout) {
  const template = await kit(type, scene => prepare(scene, type === 'airliner'))
  return assemblePassengerJet(template, type, layout)
}
