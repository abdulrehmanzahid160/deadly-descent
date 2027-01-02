// Shared by the helicopter and the plane: loading once, glossy paint, hinges, blurred rotors and lights.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clamp, smoothstep } from '../core/noise.js'
import { MODELS, PHONE } from '../device.js'

const kits = {}
/** Loads /models/aircraft/<name>.glb once. prepare(root) runs once too; every aircraft clones the result and shares its geometry and materials. */
export const kit = (name, prepare) => kits[name] ??= new GLTFLoader().loadAsync(`/${MODELS}/aircraft/${name}.glb`).then(gltf => prepare(gltf.scene)).catch(error => { kits[name] = null; throw error })

/** Clear-coated paint from a plain material. */
export function lacquer(material, extra) {
  if (PHONE) { const plain = new THREE.MeshStandardMaterial().copy(material); for (const name in extra) if (name in plain) plain[name] = extra[name]; return plain }
  const paint = new THREE.MeshPhysicalMaterial()
  THREE.MeshStandardMaterial.prototype.copy.call(paint, material)
  paint.defines = { STANDARD: '', PHYSICAL: '' }
  return Object.assign(paint, { clearcoat: 1, clearcoatRoughness: .08, ...extra })
}
function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size
  draw(canvas.getContext('2d'), size)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4
  return texture
}
let shared = null
export function common() {
  if (shared) return shared
  const radial = stops => (g, s) => { const fill = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); for (const [at, color] of stops) fill.addColorStop(at, color); g.fillStyle = fill; g.fillRect(0, 0, s, s) }
  // Spinning blades: a thin veil with soft streaks and a ring where the tips are painted.
  const disc = (streaks, tip) => canvasTexture(512, (g, s) => {
    radial([[0, 'rgba(26,28,31,0)'], [.1, 'rgba(26,28,31,.62)'], [.5, 'rgba(30,32,35,.4)'], [.93, 'rgba(34,36,39,.3)'], [.94, tip], [.985, tip], [1, 'rgba(34,36,39,0)']])(g, s)
    g.translate(s / 2, s / 2); g.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < streaks; i++) {
      const a = i / streaks * Math.PI * 2, w = Math.PI / streaks
      for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, s, a + w * k / 7, a + w * (2 - k / 7)); g.fill() }
    }
  })
  return shared = {
    rotorDisc: disc(4, 'rgba(150,152,150,.34)'), propDisc: disc(2, 'rgba(170,40,40,.2)'),
    glow: canvasTexture(64, radial([[0, 'rgba(255,255,255,1)'], [.12, 'rgba(255,255,255,.85)'], [.35, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']])),
    pool: canvasTexture(128, radial([[0, 'rgba(255,255,255,.95)'], [.4, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']])),
    circle: new THREE.CircleGeometry(1, 48), square: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    lens: Object.fromEntries(Object.entries({ red: 0xff1a12, green: 0x18ff5a, white: 0xffffff }).map(([name, color]) => [name, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .25, roughness: .25 })])),
  }
}

/** Puts named parts under a pivot at x, y, z so they turn about their hinge. The pivot is called '<first name>Pivot'. */
export function hinge(root, names, x, y, z) {
  const pivot = new THREE.Group()
  names = [names].flat(); pivot.name = `${names[0]}Pivot`; pivot.position.set(x, y, z); root.add(pivot)
  for (const name of names) { const part = root.getObjectByName(name); part.position.sub(pivot.position); pivot.add(part) }
  return pivot
}
/** Cabin fittings are only drawn when somebody is close enough to see them. */
export function cabin(root, names, distance) {
  const lod = new THREE.LOD(), near = new THREE.Group()
  for (const name of names) { const part = root.getObjectByName(name); part.castShadow = false; near.add(part) }
  lod.name = 'interior'; lod.addLevel(near, 0); lod.addLevel(new THREE.Object3D(), distance); root.add(lod)
}

const euler = new THREE.Euler(0, 0, 0, 'YXZ'), offset = new THREE.Vector3(), inverse = new THREE.Matrix4(), flat = { x: 0, y: 1, z: 0 }
const world = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), place = new THREE.Vector3(), size = new THREE.Vector3()

/** Gives a simulated body its model: adds model, applyToModel() and setNight(), and spins the rotors from update().
 *  pivot(body): height in the model of the point it turns about; rest(body): height of that point above body.y.
 *  spinners: { name, fade, axis, radius, speed, veil, hide, map, shift, sign }: node to turn, blades to fade, and the blurred disc.
 *  lights: [x, y, z, colour, size, 'beacon' | 'lamp' | undefined]. lamp: how far ahead the landing light falls. animate(dt): moving parts. */
export function dress(body, map, root, { rest, pivot, spinners, lights, lamp, animate }) {
  const res = common(), model = new THREE.Group()
  model.name = body.kind; model.add(root)
  for (const spinner of spinners) {
    spinner.node = root.getObjectByName(spinner.name)
    spinner.blades = root.getObjectByName(spinner.fade)
    // Each aircraft fades its own blades.
    spinner.blades.material = spinner.blades.material.clone(); spinner.blades.material.transparent = true
    spinner.disc = new THREE.Mesh(res.circle, new THREE.MeshLambertMaterial({ map: spinner.map, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }))
    spinner.disc.scale.setScalar(spinner.radius); spinner.disc.visible = false; spinner.disc.renderOrder = 2
    if (spinner.axis === 'y') spinner.disc.rotation.x = -Math.PI / 2
    if (spinner.axis === 'x') spinner.disc.rotation.y = Math.PI / 2
    spinner.disc.position.copy(spinner.node.position)[spinner.axis] += spinner.shift || 0
    model.add(spinner.disc); spinner.angle = 0
  }
  const sprites = lights.map(([x, y, z, color, scale, blink]) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: res.glow, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    sprite.position.set(x, y, z); sprite.scale.setScalar(scale); sprite.visible = false; sprite.userData.blink = blink; model.add(sprite)
    return sprite
  })
  const pool = new THREE.Mesh(res.square, new THREE.MeshBasicMaterial({ map: res.pool, color: 0xfff0d0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
  pool.matrixAutoUpdate = false; pool.visible = false; pool.frustumCulled = false; model.add(pool)

  let night = 0, clock = 0
  const { update } = body
  body.model = model
  body.update = (dt, input) => {
    update(dt, input)
    body.idle(dt)
  }
  body.idle = dt => {
    const step = Number.isFinite(dt) ? clamp(dt, 0, .1) : 0
    clock += step
    for (const s of spinners) s.angle = (s.angle + s.speed * body.engine ** 1.4 * step) % (Math.PI * 2)
    animate?.(step)
  }
  body.setNight = value => {
    night = clamp(value || 0, 0, 1)
    for (const lens of Object.values(res.lens)) lens.emissiveIntensity = .25 + night * 3
  }
  body.applyToModel = () => {
    model.quaternion.setFromEuler(euler.set(body.pitch, -body.heading, -body.roll))
    model.position.set(body.x, body.y + rest(body), body.z).sub(offset.set(0, pivot(body), 0).applyQuaternion(model.quaternion))
    const blur = smoothstep(.3, .85, body.engine)
    for (const s of spinners) {
      s.node.rotation[s.axis] = s.angle * (s.sign || 1)
      s.disc.visible = blur > .01; s.disc.material.opacity = blur * s.veil; s.disc.rotation.z = s.angle * .21
      s.blades.material.opacity = 1 - blur * s.hide
    }
    for (const sprite of sprites) {
      const { blink } = sprite.userData, on = blink === 'lamp' ? smoothstep(.1, .4, body.engine) : blink ? Math.max(0, Math.sin(clock * 5.2)) ** 12 : 1
      sprite.material.opacity = on * (blink === 'beacon' ? Math.max(night, body.engine > .1 ? .35 : 0) : night); sprite.visible = sprite.material.opacity > .02
    }
    const beam = body.crashed ? 0 : night * smoothstep(.1, .4, body.engine) * smoothstep(60, 20, body.altitude)
    pool.visible = beam > .02
    if (!pool.visible) return
    // The landing light is a patch of light on whatever is ahead and below.
    const reach = lamp + body.altitude * 1.3, x = body.x + Math.sin(body.heading) * reach, z = body.z - Math.cos(body.heading) * reach, width = 7 + body.altitude * .55
    map.normalAt(x, z, flat, 3)
    tilt.setFromUnitVectors(UP, normal.set(flat.x, flat.y, flat.z)).multiply(turn.setFromAxisAngle(UP, -body.heading))
    model.updateMatrix(); world.compose(place.set(x, Math.max(map.heightAt(x, z), body.y - body.altitude - 6) + .07, z), tilt, size.set(width, 1, width * 1.9))
    pool.matrix.multiplyMatrices(inverse.copy(model.matrix).invert(), world); pool.material.opacity = beam * .5
  }
  body.setNight(0); body.applyToModel()
  return body
}
