// Runs in the page that scripts/lite-models.mjs opens: loads one model, leaves out most of its triangles, and gives back a new .glb.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader, DRACO_GLTF_CONFIG } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'

const floats = (a, size) => { const out = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return out }

/** share: how much of the mesh may stay; least: never fewer triangles than this; error: how far the shape may move, as a part of its size. */
function lighten(geometry, { share, least, error }) {
  const position = geometry.attributes.position, index = geometry.index ? Uint32Array.from(geometry.index.array) : Uint32Array.from({ length: position.count }, (_, i) => i), from = index.length / 3
  const want = Math.max(least, Math.round(from * share)); let kept = index
  if (want < from) {
    const points = floats(position, 3), { normal, uv } = geometry.attributes, parts = [[normal, 3, .35], [uv, 2, .6]].filter(([a]) => a), width = parts.reduce((n, [, size]) => n + size, 0), extra = new Float32Array(position.count * width); let at = 0
    for (const [a, size] of parts) { for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) extra[i * width + at + k] = a.getComponent(i, k); at += size }
    const weights = k => parts.flatMap(([, size, weight]) => Array(size).fill(weight * k))
    for (const [e, k, flags] of [[error, 1, ['Prune']], [error * 2.5, .5, ['Prune']], [error * 2.5, .15, ['Prune', 'Permissive']], [error * 5, .05, ['Prune', 'Permissive']]]) { [kept] = MeshoptSimplifier.simplifyWithAttributes(index, points, 3, extra, width, weights(k), null, want * 3, e, flags); if (kept.length / 3 < want * 1.25) break }
    // Small loose parts may be thrown out whole; then they stay as they were.
    if (kept.length / 3 < Math.min(from, least) * .3) kept = index
  }
  // Only the corners that are still used, in smaller numbers where nobody sees it.
  const map = new Int32Array(position.count).fill(-1); let used = 0; for (const i of kept) if (map[i] < 0) map[i] = used++
  const out = new THREE.BufferGeometry(); out.name = geometry.name
  for (const [name, a] of Object.entries(geometry.attributes)) {
    if (name === 'tangent') continue
    const small = name === 'normal', Type = small ? Int8Array : a.normalized || name.startsWith('skin') ? (name === 'skinIndex' ? Uint8Array : name === 'skinWeight' ? Uint8Array : a.array.constructor) : Float32Array, size = small ? 4 : a.itemSize, array = new Type(used * size), scale = small ? 127 : name === 'skinWeight' ? 255 : 0, item = new THREE.BufferAttribute(array, size, small || name === 'skinWeight' || a.normalized)
    for (let i = 0; i < map.length; i++) if (map[i] >= 0) {
      if (scale) for (let k = 0; k < a.itemSize; k++) array[map[i] * size + k] = Math.round(a.getComponent(i, k) * scale)
      else for (let k = 0; k < a.itemSize; k++) item.setComponent(map[i], k, Type === Float32Array ? Math.round(a.getComponent(i, k) * 4096) / 4096 : a.getComponent(i, k)) // Round numbers pack much smaller.
      if (name === 'skinWeight') { let sum = 0, best = 0; for (let k = 0; k < 4; k++) { const v = array[map[i] * 4 + k]; sum += v; if (v > array[map[i] * 4 + best]) best = k } array[map[i] * 4 + best] += 255 - sum }
    }
    // Normals have three numbers; the fourth byte only keeps them in step with four.
    if (small) { const rows = new THREE.InterleavedBuffer(array, 4); out.setAttribute(name, new THREE.InterleavedBufferAttribute(rows, 3, 0, true)) } else out.setAttribute(name, item)
  }
  const list = used < 65536 ? Uint16Array.from(kept, i => map[i]) : Uint32Array.from(kept, i => map[i]); out.setIndex(new THREE.BufferAttribute(list, 1))
  return [out, from, list.length / 3]
}

window.lite = async (url, rule) => {
  await MeshoptSimplifier.ready; MeshoptSimplifier.useExperimentalFeatures = true
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)).loadAsync(url), scene = new THREE.Scene(), done = new Map(), maps = new Set(), rows = []
  scene.name = gltf.scene.name; scene.userData = gltf.scene.userData; while (gltf.scene.children.length) scene.add(gltf.scene.children[0])
  let from = 0, to = 0
  scene.traverse(o => {
    if (!o.isMesh) return
    const own = Object.entries(rule.parts || {}).find(([name]) => new RegExp(name).test(o.name))?.[1]
    if (!done.has(o.geometry)) { done.set(o.geometry, lighten(o.geometry, { ...rule, ...own })); const [, a, b] = done.get(o.geometry); rows.push(`${o.name} ${a}>${b}`); from += a; to += b }
    o.geometry = done.get(o.geometry)[0]
    for (const m of [o.material].flat()) for (const v of Object.values(m)) if (v?.isTexture && v.image) maps.add(v)
  })
  for (const t of maps) t.userData.mimeType = 'image/webp'
  const buffer = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false, maxTextureSize: rule.texture || 512, animations: gltf.animations })
  let text = ''; const bytes = new Uint8Array(buffer); for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return { data: btoa(text), from, to, rows, maps: maps.size }
}
