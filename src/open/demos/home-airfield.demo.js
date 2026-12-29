import { buildHomeAirfield } from '../airports/home-airfield.js'
import { buildAirfields } from '../buildings/airfields.js'
import { createGround } from '../buildings/ground.js'
import { createMaterials } from '../buildings/materials.js'
import { createPlan, Writer } from '../buildings/mesh.js'
import { createCloth } from '../buildings/moving.js'
import { HOME_AIRFIELD } from '../core/mapData.js'
import { createColliders } from '../core/colliders.js'
import { createWorldMap } from '../core/worldMap.js'

function makeGeometry(THREE, g) {
  const geometry = new THREE.BufferGeometry()
  for (const [name, data, size, normalized] of [
    ['position', g.pos, 3, false], ['normal', g.nor, 4, true], ['tuv', g.uv, 2, false],
    ['tint', g.tint, 4, true], ['aux', g.aux, 4, false],
  ]) geometry.setAttribute(name, new THREE.BufferAttribute(data.subarray(0, g.v * size), size, normalized))
  geometry.setIndex([...g.cast, ...g.rest])
  return geometry
}

export default async function homeAirfieldDemo({ THREE, scene, camera, studio, renderer }) {
  const { floor, sun } = studio()
  floor.removeFromParent()
  const map = createWorldMap(), materials = createMaterials('medium')
  const plan = createPlan({ map, colliders: createColliders() }), writer = new Writer(plan)
  Object.assign(plan, { parking: [], flags: [], ground: createGround() })
  buildAirfields(plan, writer)
  buildHomeAirfield(plan, writer)
  scene.add(createCloth(plan.flags, materials).object)

  const nightObjects = []
  for (const name of ['home-strip', 'home-airfield']) {
    const zone = plan.zones.get(name)
    for (const [set, data] of Object.entries(zone.sets)) {
      if (!data?.v || set === 'far') continue
      const mesh = new THREE.Mesh(makeGeometry(THREE, data), materials[set])
      mesh.position.set(zone.x, zone.y, zone.z)
      mesh.receiveShadow = set === 'solid' || set === 'marks'
      mesh.castShadow = zone.shadow && set === 'solid' && data.cast.length > 0
      mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, data.cast.length)
      mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, Infinity)
      if (set === 'pool') { mesh.renderOrder = 2; nightObjects.push(mesh) }
      if (set === 'glass') mesh.renderOrder = 3
      scene.add(mesh)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(zone.glows.flatMap(g => [g.x, g.y, g.z]), 3))
    geometry.setAttribute('tint', new THREE.Float32BufferAttribute(zone.glows.flatMap(g => [g.r ** 2.2, g.g ** 2.2, g.b ** 2.2]), 3))
    geometry.setAttribute('look', new THREE.Float32BufferAttribute(zone.glows.flatMap(g => [g.size, g.blink, Number(g.always)]), 3))
    const glows = new THREE.Points(geometry, materials.glow)
    glows.renderOrder = 4
    scene.add(glows)
    nightObjects.push(glows)
  }

  const terrain = new THREE.PlaneGeometry(map.size, map.size, 256, 256).rotateX(-Math.PI / 2)
  const vertices = terrain.attributes.position, colors = new Float32Array(vertices.count * 3), color = new THREE.Color()
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getZ(i), h = map.terrainAt(x, z)
    vertices.setY(i, h - .028)
    const variation = .027 * Math.sin(x * .05 + z * .014) * Math.cos(z * .041)
    color.setHSL(.233 + variation, .22, .35 + variation + h * .00044).toArray(colors, i * 3)
  }
  terrain.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  terrain.computeVertexNormals()
  const ground = new THREE.Mesh(terrain, new THREE.MeshStandardMaterial({ vertexColors: true }))
  ground.receiveShadow = true
  scene.add(ground)

  const { x, z } = HOME_AIRFIELD.hangar, y = map.heightAt(x, z)
  const sky = new THREE.HemisphereLight(0xdcecff, 0xa28871)
  scene.add(sky, sun.target)
  Object.assign(sun.shadow.camera, { left: -37, right: 37, top: 37, bottom: -37, far: 155 })
  sun.shadow.camera.updateProjectionMatrix()

  const shot = (eye, target, fov, dark = false) => () => {
    scene.background.setHex(dark ? 0x142437 : 0xa8bece)
    scene.fog = new THREE.FogExp2(scene.background, dark ? .0016 : .00085)
    scene.environmentIntensity = dark ? .09 : .42
    sky.intensity = dark ? .20 : .72
    sun.intensity = dark ? .38 : 2.85
    sun.color.setHex(dark ? 0x93b3e5 : 0xffe9ca)
    sun.target.position.set(x + target[0], y, z + target[2])
    sun.position.set(x + target[0] - 46, y + 40, z + target[2] + 32)
    materials.night.value = Number(dark)
    for (const object of nightObjects) object.visible = dark
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.position.set(x + eye[0], y + eye[1], z + eye[2])
    camera.lookAt(x + target[0], y + target[1], z + target[2])
    materials.glow.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(fov * Math.PI / 360))
  }
  return {
    update(_dt, time) { materials.time.value = time },
    shots: {
      apron: shot([-46, 1.68, -15], [-8, 3.6, 2.5], 50),
      inside: shot([-14, 2.2, 0], [6, 2.75, 0], 76),
      lounge: shot([7, 1.8, 3.2], [3, 1.9, -12.5], 67),
      mezzanine: shot([-9, 2, -2.7], [4, 2.8, 10.1], 65),
      air: shot([-105, 69, 62], [-39, 1.1, -6], 52),
      east: shot([151, 70, 96], [85, 0, 26], 52),
      eastNight: shot([110, 3.3, 46], [87, 2.4, -10], 67, true),
      night: shot([-43, 1.68, -19], [-9, 3.25, -1], 50, true),
    },
  }
}
