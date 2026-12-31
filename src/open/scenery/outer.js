// Land beyond the map: wooded hills running into high snowy ranges, so that no edge shows, even from the air.
import * as THREE from 'three'
import { clamp } from '../core/noise.js'
import { sandAt } from '../core/sea.js'
import { LAND_REACH, forestDensity, outerHeight, rangeLift } from './placement.js'
import { GROUND } from './shared.js'
import { dataTexture } from './textures.js'

const AROUND = 1152, ROWS = 36, SECTORS = 8, SHAPE = 512

export function createOuterLand({ map, shared }) {
  // A map of normals and forest is much finer than the mesh, and carries most of the detail.
  const reach = LAND_REACH + 60, cell = reach * 2 / SHAPE, field = new Float32Array(SHAPE * SHAPE), data = new Uint16Array(SHAPE * SHAPE * 4), half = THREE.DataUtils.toHalfFloat
  const centre = i => (i + .5) * cell - reach
  const inner = map.half - cell * 3
  for (let j = 0, k = 0; j < SHAPE; j++) for (let i = 0; i < SHAPE; i++, k++) { const x = centre(i), z = centre(j); if (Math.abs(x) > inner || Math.abs(z) > inner) field[k] = outerHeight(x, z) }
  for (let j = 0, k = 0; j < SHAPE; j++) for (let i = 0; i < SHAPE; i++, k++) {
    const x = centre(i), z = centre(j)
    if (Math.abs(x) < inner + cell && Math.abs(z) < inner + cell) continue
    const at = (a, b) => field[clamp(b, 0, SHAPE - 1) * SHAPE + clamp(a, 0, SHAPE - 1)]
    const nx = at(i - 1, j) - at(i + 1, j), nz = at(i, j - 1) - at(i, j + 1), l = Math.hypot(nx, nz, cell * 2)
    data[k * 4] = half(nx / l); data[k * 4 + 1] = half(nz / l); data[k * 4 + 2] = half(forestDensity(x, z, field[k] - rangeLift(x, z))); data[k * 4 + 3] = half(1 + 2 * sandAt(x, z))
  }
  const shape = dataTexture(data, SHAPE, SHAPE, { type: THREE.HalfFloatType, wrap: THREE.ClampToEdgeWrapping })
  const material = shared.patch(new THREE.MeshLambertMaterial(), 'outer', {
    uniforms: { uShape: { value: shape } },
    pars: `uniform sampler2D uShape; ${GROUND}`,
    colour: `vec4 facts = texture2D(uShape, vAt.xz / ${(reach * 2).toFixed(1)} + .5);
      vec3 groundNormal = vec3(facts.x, sqrt(max(.02, 1. - dot(facts.xy, facts.xy))), facts.y);
      groundSand = clamp((facts.w - 1.) * .5, 0., 1.);
      diffuseColor.rgb = groundColour(vAt, groundNormal, facts.z, 28., distance(vAt, cameraPosition));`,
    surface: 'normal = toView(groundNormal);',
  })
  const group = new THREE.Group(), per = AROUND / SECTORS
  group.name = 'outer land'
  for (let sector = 0; sector < SECTORS; sector++) {
    const position = [], index = []
    for (let a = 0; a <= per; a++) {
      const angle = (sector * per + a) / AROUND * Math.PI * 2, dx = Math.sin(angle), dz = -Math.cos(angle), border = map.half / Math.max(Math.abs(dx), Math.abs(dz))
      for (let row = 0; row <= ROWS; row++) {
        // The first two rows lie just under the map's own ground and hide the seam.
        const r = row === 0 ? border - 70 : border + (LAND_REACH - border) * ((row - 1) / (ROWS - 1)) ** 1.55, x = dx * r, z = dz * r
        position.push(x, row === 0 ? map.terrainAt(x, z) - 14 : row === 1 ? map.terrainAt(x, z) - .5 : outerHeight(x, z), z)
        if (a && row) { const k = a * (ROWS + 1) + row; index.push(k, k - ROWS - 1, k - 1, k - 1, k - ROWS - 1, k - ROWS - 2) }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index)
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(position.length).fill(0).map((_, i) => i % 3 === 1 ? 127 : 0), 3, true))
    const mesh = new THREE.Mesh(geometry, material); mesh.matrixAutoUpdate = false
    group.add(mesh)
  }
  return { group, destroy() { for (const mesh of group.children) mesh.geometry.dispose(); material.dispose(); shape.dispose() } }
}
