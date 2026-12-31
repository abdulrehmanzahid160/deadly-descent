// The wake behind a boat: a ribbon of foam that lies flat on the water, widens and fades away.
import * as THREE from 'three'

const POINTS = 60, GAP = 1.6, LIFE = 7.5
function foam() {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 256; const c = canvas.getContext('2d'), image = c.createImageData(128, 256), { data } = image; let seed = 9; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const cells = Array.from({ length: 17 * 33 }, random), at = (u, v) => { const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = (a, b) => cells[(b % 32) * 17 + a % 16]; return (k(i, j) * (1 - s) + k(i + 1, j) * s) * (1 - t) + (k(i, j + 1) * (1 - s) + k(i + 1, j + 1) * s) * t }
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const side = Math.abs(x / 63.5 - 1), rough = at(x / 8, y / 8) * .6 + at(x / 4 % 16, y / 4 % 32) * .4, edge = Math.exp(-(((side - .8) / .13) ** 2)), churn = Math.exp(-((side / .42) ** 2)) * .75, i = (y * 128 + x) * 4
    data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = 255 * Math.min(1, Math.max(0, (edge + churn) * (rough * 2.1 - .35)))
  }
  c.putImageData(image, 0, 0); const map = new THREE.CanvasTexture(canvas); map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4; return map
}
let texture = null

export function createWake(scene) {
  const place = new Float32Array(POINTS * 6), tint = new Float32Array(POINTS * 8).fill(1), uv = new Float32Array(POINTS * 4), index = []; for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(place, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(tint, 4)); geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geometry.setIndex(index)
  const material = new THREE.MeshBasicMaterial({ map: texture ??= foam(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; scene.add(mesh)
  let trail = [], way = 0
  /** body: the boat. level: height of the water. */
  function update(dt, body, level, night = 0) {
    const { x, z, heading, strength } = body.wake, last = trail[0], moved = last ? Math.hypot(x - last.x, z - last.z) : Infinity
    for (const p of trail) p.t += dt; trail = trail.filter(p => p.t < LIFE)
    if (moved > 40) trail = []
    if (moved > GAP && (strength > .02 || trail.length)) { way += Math.min(moved, GAP * 2); trail.unshift({ x, z, s: Math.sin(heading), c: Math.cos(heading), t: 0, power: strength, way }); trail.length = Math.min(trail.length, POINTS - 1) }
    mesh.visible = trail.length > 1 && trail.some(p => p.power > .02); if (!mesh.visible) return
    material.color.setScalar(1 - night * .84)
    const list = [{ x, z, s: Math.sin(heading), c: Math.cos(heading), t: 0, power: strength, way: way + Math.min(moved, GAP) }, ...trail]
    for (let i = 0; i < POINTS; i++) {
      const p = list[Math.min(i, list.length - 1)], half = .75 + p.t * .62 + Math.min(1, p.t) * .5, alpha = i >= list.length - 1 ? 0 : p.power ** .7 * (1 - p.t / LIFE) ** 1.4 * .95
      for (let k = 0; k < 2; k++) { const side = k ? half : -half, n = i * 2 + k; place[n * 3] = p.x + p.c * side; place[n * 3 + 1] = level + .07; place[n * 3 + 2] = p.z + p.s * side; tint[n * 4 + 3] = alpha; uv[n * 2] = k; uv[n * 2 + 1] = p.way / 9 }
    }
    for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true
  }
  return { mesh, update, destroy() { scene.remove(mesh); geometry.dispose(); material.dispose() } }
}
