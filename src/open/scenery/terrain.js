// The map's ground. One draw call: square patches of a shared grid, placed per instance and shaped by a height texture.
import * as THREE from 'three'
import { clamp, lerp, smoothstep } from '../core/noise.js'
import { sandAt } from '../core/sea.js'
import { GROUND, instanceAttribute, upload } from './shared.js'
import { dataTexture } from './textures.js'

const PATCH = 16, LEVELS = 4, MAX_PATCHES = 900
// A patch of level L is used up to RANGE[L] metres. Each range must outgrow the one before by about the diagonal
// of the next patch, so a patch has fully blended to the coarser shape before it meets a coarser neighbour.
const RANGE = { low: [330, 1000, 2500], medium: [520, 1240, 2800], high: [760, 1600, 3300] }

/** Heights for each detail level at every grid point: r = the real map, g, b, a = the surface of 16, 32 and 64 m cells. */
export function detailHeights(map) {
  const { side, n, cell, half, heights } = map, out = new Float32Array(side * side * 4), keep = new Uint8Array(side * side)
  for (let k = 0; k < heights.length; k++) out[k * 4] = heights[k]
  // Coarse levels must stay below roads and paved pads, or far roads would be buried.
  for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) {
    const x = i * cell - half, z = j * cell - half, r = map.quickRoad(x, z)
    if ((r && r.dist < r.road.halfWidth + 9) || ((z > 530 || x < -1440) && map.areas.some(a => Math.abs(x - a.x) < a.hx + cell && Math.abs(z - a.z) < a.hz + cell))) keep[k] = 1
  }
  for (let level = 1; level < LEVELS; level++) {
    const step = 1 << level, across = n / step + 1, coarse = new Float32Array(across * across)
    for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) coarse[j * across + i] = heights[j * step * side + i * step]
    const at = [0, 0, 0], share = [0, 0, 0]
    const corners = (i, j) => {
      const a = Math.min(across - 2, Math.floor(i / step)), b = Math.min(across - 2, Math.floor(j / step)), u = i / step - a, v = j / step - b, k = b * across + a
      at[1] = u + v <= 1 ? k + 1 : k + across; at[2] = u + v <= 1 ? k + across : k + 1; at[0] = u + v <= 1 ? k : k + across + 1
      share[1] = u + v <= 1 ? u : 1 - u; share[2] = u + v <= 1 ? v : 1 - v; share[0] = 1 - share[1] - share[2]
      return coarse[at[0]] * share[0] + coarse[at[1]] * share[1] + coarse[at[2]] * share[2]
    }
    for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) if (keep[k]) {
      const over = corners(i, j) - heights[k]
      if (over > 0) for (let q = 0; q < 3; q++) if (share[q] > 0) coarse[at[q]] -= over
    }
    for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k++) out[k * 4 + level] = corners(i, j)
  }
  return out
}

/** Distance to the nearest asphalt or slab in metres, -4..28 stored as 0..255, one value every 4 m. */
function edgeTexture(map) {
  const size = 1024, cell = 4, field = new Float32Array(size * size).fill(28), data = new Uint8Array(size * size)
  const spread = (x0, x1, z0, z1, distance) => {
    const index = v => clamp(Math.floor((v + 2048) / cell), 0, size), i0 = index(x0 - 30), i1 = index(x1 + 34), j0 = index(z0 - 30), j1 = index(z1 + 34)
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const d = distance((i + .5) * cell - 2048, (j + .5) * cell - 2048), k = j * size + i; if (d < field[k]) field[k] = d }
  }
  for (const road of map.roads) for (let s = 0; s < road.segments; s += 2) {
    const e = Math.min(road.segments, s + 2), ax = road.xs[s], az = road.zs[s], bx = road.xs[e], bz = road.zs[e], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz
    spread(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), (x, z) => { const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1); return Math.hypot(x - ax - dx * t, z - az - dz * t) - road.halfWidth })
  }
  for (const a of map.areas) spread(a.x - a.hx, a.x + a.hx, a.z - a.hz, a.z + a.hz, (x, z) => { const dx = Math.abs(x - a.x) - a.hx, dz = Math.abs(z - a.z) - a.hz; return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz) })
  for (let k = 0; k < data.length; k++) data[k] = Math.round((clamp(field[k], -4, 28) + 4) / 32 * 255)
  return dataTexture(data, size, size, { format: THREE.RedFormat, wrap: THREE.ClampToEdgeWrapping, mipmaps: false })
}

/** Normal x and z (half floats, so gentle slopes do not band), forest density (-1 = mown lawn) and a soft hollow shade, plus 2 on sand. */
function surfaceTexture(map, rules, forest) {
  const { side, heights, cell } = map, data = new Uint16Array(side * side * 4), half = THREE.DataUtils.toHalfFloat
  const at = (i, j) => heights[clamp(j, 0, side - 1) * side + clamp(i, 0, side - 1)]
  for (let j = 0, k = 0; j < side; j++) for (let i = 0; i < side; i++, k += 4) {
    const nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), l = Math.hypot(nx, nz, 2 * cell)
    const around = (at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3)) / 4 - at(i, j)
    const x = i * cell - map.half, z = j * cell - map.half, sand = z > 1200 ? sandAt(x, z) : 0, lawn = (1 - smoothstep(-3, 9, rules.padEdge(x, z))) * (1 - sand)
    data[k] = half(nx / l); data[k + 1] = half(nz / l); data[k + 2] = half(lerp(forest[j * side + i], -1, lawn)); data[k + 3] = half(lerp(1 - .42 * smoothstep(0, 14, around), 3, sand))
  }
  return dataTexture(data, side, side, { type: THREE.HalfFloatType, wrap: THREE.ClampToEdgeWrapping, mipmaps: false })
}

export const HEIGHTS = /* glsl */`
uniform highp sampler2D uHeights;
/** Height of the ground triangle under a point; the same split as map.terrainAt. */
float groundHeight(vec2 at) {
  vec2 g = clamp((at + 2048.) / 8., vec2(0.), vec2(511.999)), f = fract(g); ivec2 i = ivec2(g);
  float b = texelFetch(uHeights, i + ivec2(1, 0), 0).r, c = texelFetch(uHeights, i + ivec2(0, 1), 0).r;
  bool first = f.x + f.y <= 1.; float a = texelFetch(uHeights, first ? i : i + ivec2(1), 0).r;
  vec2 t = first ? f : 1. - f.yx;
  return a + (b - a) * t.x + (c - a) * t.y;
}`

export function createTerrain({ map, rules, shared, forest }) {
  const heightTexture = dataTexture(detailHeights(map), map.side, map.side, { type: THREE.FloatType, wrap: THREE.ClampToEdgeWrapping, mipmaps: false })
  heightTexture.minFilter = heightTexture.magFilter = THREE.NearestFilter
  const uniforms = {
    uHeights: { value: heightTexture }, uSurface: { value: surfaceTexture(map, rules, forest) }, uEdge: { value: edgeTexture(map) }, uRange: { value: new THREE.Vector4() },
  }
  const geometry = new THREE.InstancedBufferGeometry(), grid = [], index = [], across = PATCH + 1
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) grid.push(i, 0, j)
  for (let j = 0; j < PATCH; j++) for (let i = 0; i < PATCH; i++) { const a = j * across + i; index.push(a, a + across, a + 1, a + 1, a + across, a + across + 1) }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)); geometry.setIndex(index)
  const patches = instanceAttribute(4, MAX_PATCHES)
  geometry.setAttribute('aPatch', patches); geometry.instanceCount = 0
  const material = shared.patch(new THREE.MeshLambertMaterial(), 'terrain', {
    uniforms,
    vertexPars: `attribute vec4 aPatch; uniform highp sampler2D uHeights; uniform vec4 uRange;
      float pick(vec4 h, float level) { return level < .5 ? h.r : level < 1.5 ? h.g : level < 2.5 ? h.b : h.a; }`,
    normal: 'vec3 objectNormal = vec3(0., 1., 0.);',
    position: `ivec2 cellAt = ivec2(aPatch.xy + position.xz * aPatch.z + .5);
      vec4 h = texelFetch(uHeights, cellAt, 0);
      vec3 transformed = vec3(float(cellAt.x) * 8. - 2048., h.r, float(cellAt.y) * 8. - 2048.);
      float reach = aPatch.w < .5 ? uRange.x : aPatch.w < 1.5 ? uRange.y : uRange.z;
      float blend = aPatch.w > 2.5 ? 0. : clamp((distance(transformed, uEye) / reach - .72) / .26, 0., 1.);
      transformed.y = mix(pick(h, aPatch.w), pick(h, aPatch.w + 1.), blend);`,
    pars: `uniform sampler2D uSurface, uEdge; ${GROUND}`,
    colour: `vec4 facts = texture2D(uSurface, (vAt.xz + 2052.) / 4104.);
      vec3 groundNormal = vec3(facts.x, sqrt(max(.02, 1. - dot(facts.xy, facts.xy))), facts.y);
      float edge = texture2D(uEdge, vAt.xz / 4096. + .5).r * 32. - 4.;
      groundSand = clamp((facts.w - 1.) * .5, 0., 1.);
      diffuseColor.rgb = groundColour(vAt, groundNormal, facts.z, edge, distance(vAt, cameraPosition)) * min(facts.w, 1.);`,
    surface: 'normal = toView(groundNormal);',
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'terrain'

  // Height bounds for every patch of every level.
  const bounds = []
  for (let level = 0; level < LEVELS; level++) {
    const span = PATCH << level, count = map.n / span, box = new Float32Array(count * count * 2)
    for (let q = 0; q < count * count; q++) {
      const i0 = q % count * span, j0 = Math.floor(q / count) * span
      let min = 1e9, max = -1e9
      for (let j = 0; j <= span; j += 2) for (let i = 0; i <= span; i += 2) { const h = map.heights[(j0 + j) * map.side + i0 + i]; if (h < min) min = h; if (h > max) max = h }
      box[q * 2] = min - 12; box[q * 2 + 1] = max + 2
    }
    bounds.push(box)
  }
  let range = RANGE.medium, count = 0
  const box = new THREE.Box3(), array = patches.array
  function visit(level, i, j, eye, frustum) {
    const span = PATCH << level, size = span * map.cell, x = i * size - map.half, z = j * size - map.half, q = (j * (map.n / span) + i) * 2
    box.min.set(x, bounds[level][q], z); box.max.set(x + size, bounds[level][q + 1], z + size)
    if (frustum && !frustum.intersectsBox(box)) return
    if (level > 0 && box.distanceToPoint(eye) < range[level - 1]) { for (let k = 0; k < 4; k++) visit(level - 1, i * 2 + (k & 1), j * 2 + (k >> 1), eye, frustum); return }
    if (count === MAX_PATCHES) return
    array[count * 4] = i * span; array[count * 4 + 1] = j * span; array[count * 4 + 2] = 1 << level; array[count * 4 + 3] = level
    count++
  }
  return {
    mesh, uniforms,
    /** Chooses patches for an eye point. Without a frustum everything is drawn (used for reflections). */
    select(eye, frustum) {
      count = 0
      const top = LEVELS - 1, roots = map.n / (PATCH << top)
      for (let j = 0; j < roots; j++) for (let i = 0; i < roots; i++) visit(top, i, j, eye, frustum)
      geometry.instanceCount = count; upload(patches, count)
    },
    setQuality(q) { range = RANGE[q]; uniforms.uRange.value.set(range[0], range[1], range[2], 0) },
    destroy() { geometry.dispose(); material.dispose(); for (const u of [uniforms.uHeights, uniforms.uSurface, uniforms.uEdge]) u.value.dispose() },
  }
}
