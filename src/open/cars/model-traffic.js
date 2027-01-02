// Everyday traffic: sedan, taxi, hatchback, estate, SUV, pickup, van and city bus, all in one small file.
// A car is one body mesh, two lamp meshes and one wheel used four times. Paint, trim, chrome and windows share the body's
// material: the red channel of its roughness map says where the paint is, and window UVs are -1.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MODELS } from '../device.js'
import { own } from './model-shared.js'

const FILE = `${import.meta.env?.BASE_URL ?? '/'}${MODELS}/cars/traffic-cars.glb`

/** A subclass, not onBeforeCompile on an instance, because clone() has to keep the shader change (fleet.js clones the paint). */
class BodyMaterial extends THREE.MeshStandardMaterial {
  constructor(options) { super(options); this.name = 'traffic-body' }
  onBeforeCompile(shader) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', `
        bool pane = vMapUv.x < -.5;
        vec3 coat = diffuse;
        #ifdef USE_COLOR
          coat *= vColor.rgb;
        #endif
        diffuseColor.rgb = texture2D(map, vMapUv).rgb * mix(vec3(1.), coat, texture2D(roughnessMap, vRoughnessMapUv).r);
        if (pane) diffuseColor.rgb = vec3(.006, .008, .01);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (pane) { roughnessFactor = .05; metalnessFactor = 0.; }')
  }
  customProgramCacheKey() { return 'traffic-body' }
}

/** Plain float geometry in the car's own space: the file stores it packed, which cannot be moved or merged. */
function unpack(mesh) {
  const out = new THREE.BufferGeometry(), { attributes, index } = mesh.geometry
  for (const name of ['position', 'normal', 'uv']) {
    const from = attributes[name], size = from.itemSize, data = new Float32Array(from.count * size)
    for (let i = 0; i < from.count; i++) for (let k = 0; k < size; k++) data[i * size + k] = from.getComponent(i, k)
    out.setAttribute(name, new THREE.BufferAttribute(data, size))
  }
  out.setIndex(new THREE.BufferAttribute(Uint16Array.from(index.array), 1))
  mesh.updateMatrix()
  return own(out.applyMatrix4(mesh.matrix))
}

function createModel(root, lampOf) {
  const id = root.name, { dims, wheels: spots } = root.userData, part = {}
  for (const mesh of root.children) part[mesh.name.slice(id.length + 1)] = { geometry: unpack(mesh), source: mesh.material }
  const { map, roughnessMap } = part.body.source
  const body = own(new BodyMaterial({ map, roughnessMap, metalnessMap: roughnessMap, roughness: 1, metalness: 1, envMapIntensity: 1.15 }))
  const brake = lampOf(part.brake.source, 'brake'), head = lampOf(part.head.source, 'head')
  const wheelMaterial = part.wheel.source === part.body.source ? body : part.wheel.source
  const add = (parent, geometry, material, name, cast) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name; mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh)
    return mesh
  }
  return {
    id, dims,
    /** A car in any colour (the taxi stays yellow, the bus white with stripes in that colour). Only the paint is its own. */
    make(color = '#b9bfc0') {
      const group = new THREE.Group(), paint = body.clone()
      paint.color.set(color); group.name = id
      add(group, part.body.geometry, paint, 'body', true)
      add(group, part.head.geometry, head, 'head', false); add(group, part.brake.geometry, brake, 'brake', false)
      const wheels = spots.map(([x, y, z]) => {
        const steer = new THREE.Group(), spin = new THREE.Group(), left = x < 0, front = z < 0
        steer.position.set(x, y, z); steer.add(spin); group.add(steer)
        // The file holds a left wheel; turned round it is a right one.
        const wheel = add(spin, part.wheel.geometry, wheelMaterial, 'wheel', true); if (!left) wheel.rotation.y = Math.PI
        return { spin, steer: front ? steer : null, front, left, radius: dims.wheelRadius }
      })
      group.userData = {
        dims, paint, wheels, steeringWheel: null, brakeLights: brake, headLights: head, reverseLights: null,
        seat: { x: -.38, y: dims.height * .75, z: dims.length > 6 ? -dims.length * .42 : -.1 }, door: { x: -dims.width / 2 - .5, z: dims.length > 6 ? -dims.length * .42 : -.1 },
      }
      return group
    },
  }
}

let job = null
/** Resolves to [{ id, dims, make(color) }]. Loads once, however often it is called. */
export function loadTrafficModels() {
  job ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(FILE).then(({ scene }) => {
    const lamps = new Map()
    scene.traverse(mesh => {
      if (!mesh.isMesh) return
      own(mesh.material)
      for (const value of Object.values(mesh.material)) if (value?.isTexture) { value.anisotropy = 4; own(value) }
    })
    // Two sets of lamp glass serve all cars. By day they only shimmer; traffic turns them up through its own copies.
    const lampOf = (material, kind) => {
      if (!lamps.has(material)) { lamps.set(material, material); material.emissiveIntensity = kind === 'brake' ? .35 : .3; material.envMapIntensity = 1.2 }
      return material
    }
    return scene.children.map(root => createModel(root, lampOf))
  }).catch(error => { job = null; throw error })
  return job
}
