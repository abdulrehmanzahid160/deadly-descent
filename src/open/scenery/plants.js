// Shapes of trees and bushes (one unit tall), and pictures of them from four heights for drawing distant ones as single cards.
import * as THREE from 'three'
import { seeded, lerp, clamp } from '../core/noise.js'

export const CELLS = 4
export const ANGLES = [0, .38, .80, 1.28] // Heights (radians above the horizon) from which each plant is photographed.
export const WIDTHS = [.36, .47, .86, 1.3] // Crown width per unit of height: spruce, fir, broadleaf, bush.

const sheet = () => ({ position: [], normal: [], uv: [], shade: [], index: [] })
/** shade = depth in the crown; bark = 1 on wood. */
function push(out, p, n, u, v, shade, bark = 0) {
  const l = Math.hypot(...n) || 1
  out.position.push(...p); out.normal.push(n[0] / l, n[1] / l, n[2] / l); out.uv.push(u, v); out.shade.push(shade, bark)
  return out.position.length / 3 - 1
}
/** place(x, y, z) moves the finished points, which is how limbs are bent away from the trunk. */
function stem(out, height, radius, place = (x, y, z) => [x, y, z]) {
  const sides = 6, rows = 3, first = out.position.length / 3
  for (let r = 0; r <= rows; r++) for (let i = 0; i <= sides; i++) {
    const t = r / rows, a = i / sides * Math.PI * 2, w = radius * (1 - t * .8) * (r === 0 ? 1.35 : 1)
    push(out, place(Math.cos(a) * w, t * height - .01, Math.sin(a) * w), [Math.cos(a), .1, Math.sin(a)], i / sides, t * 3, .75, 1)
  }
  for (let r = 0; r < rows; r++) for (let i = 0; i < sides; i++) { const a = first + r * (sides + 1) + i, b = a + sides + 1; out.index.push(a, b, a + 1, a + 1, b, b + 1) }
}
/** Whorls of drooping branches. Each branch is folded along its spine, so it has volume from every side. */
function conifer(seed, width, levels, droop) {
  const out = sheet(), rng = seeded(seed)
  stem(out, .93, .0145)
  for (let level = 0; level < levels; level++) {
    const t = level / levels, y = .075 + .87 * t ** .92, count = t < .6 ? 6 : t < .85 ? 5 : 4, reach = width / 2 * ((1 - t) ** .78 * .97 + .06)
    for (let b = 0; b < count; b++) {
      const angle = level * 2.4 + b / count * 6.283 + (rng() - .5) * .5, len = reach * (.82 + rng() * .32), fall = lerp(-droop, .42, t ** .8) + (rng() - .5) * .14, wide = len * .5 + .012
      const c = Math.cos(angle), s = Math.sin(angle), ids = []
      for (let r = 0; r < 3; r++) for (let k = -1; k <= 1; k++) {
        const f = r / 2, along = len * f, across = wide * k * (r === 0 ? .8 : 1), up = y + along * fall - f * f * len * .13 - Math.abs(k) * wide * .34
        ids.push(push(out, [c * along - s * across, up, s * along + c * across], [c * (.35 + f * .7) - s * k * .3, .62, s * (.35 + f * .7) + c * k * .3], .25 + k * .245, .02 + f * .96, lerp(.34, 1, f) * lerp(.72, 1, t)))
      }
      for (let r = 0; r < 2; r++) for (let k = 0; k < 2; k++) { const a = ids[r * 3 + k], d = ids[r * 3 + k + 3]; out.index.push(a, d, a + 1, a + 1, d, d + 1) }
    }
  }
  for (const a of [0, 1.57]) { // The leading shoot.
    const c = Math.cos(a) * .035, s = Math.sin(a) * .035, ids = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([k, v]) => push(out, [c * k, .87 + v * .13, s * k], [c * k * 8, .7, s * k * 8], .25 + k * .24, v, .95))
    out.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3])
  }
  return out
}
/** Clumps of leaf sprays round a crown that starts at height `low`. */
function leafy(seed, width, { low, clumps, sprays, size, wood }) {
  const out = sheet(), rng = seeded(seed), middle = (1 + low) / 2, tall = (1 - low) / 2
  if (wood) {
    stem(out, low + tall * 1.1, .024)
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + rng(); stem(out, .34, .011, (x, y, z) => [x + Math.cos(a) * y * .62, low * .72 + y * .8, z + Math.sin(a) * y * .62]) }
  }
  for (let c = 0; c < clumps; c++) {
    const a = c * 2.4, v = (c + .5) / clumps * 1.7 - .8, ring = Math.sqrt(Math.max(0, 1 - v * v)) * .62
    const centre = [Math.cos(a) * ring * width / 2, middle + v * tall * .66, Math.sin(a) * ring * width / 2]
    for (let k = 0; k < sprays; k++) {
      const z = rng() * 2 - 1, q = rng() * 6.283, r = Math.sqrt(1 - z * z), dir = [r * Math.cos(q), z, r * Math.sin(q)]
      const p = centre.map((o, i) => o + dir[i] * size * .62), from = [p[0] / (width / 2), (p[1] - middle) / tall, p[2] / (width / 2)]
      // Each card roughly faces outwards, with a random twist.
      const n = new THREE.Vector3(dir[0] + from[0] * .6 + rng() - .5, dir[1] + .2 + rng() - .5, dir[2] + from[2] * .6 + rng() - .5).normalize()
      const u = new THREE.Vector3(0, 1, 0).cross(n).normalize().applyAxisAngle(n, rng() * 6), w = n.clone().cross(u), h = size * (.52 + rng() * .2)
      const shade = lerp(.36, 1.05, clamp(Math.hypot(...from) * .72 + from[1] * .22, 0, 1))
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => {
        const at = [p[0] + (u.x * s + w.x * t) * h, Math.max(.005, p[1] + (u.y * s + w.y * t) * h), p[2] + (u.z * s + w.z * t) * h]
        return push(out, at, [at[0] / width * 2, (at[1] - middle) / tall + .45, at[2] / width * 2], .75 + s * .245, .5 + t * .49, shade)
      })
      out.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3])
    }
  }
  return out
}
export function plantShapes() {
  return [conifer(31, WIDTHS[0], 13, .52), conifer(47, WIDTHS[1], 11, .30), leafy(59, .80, { low: .26, clumps: 13, sprays: 9, size: .25, wood: true }), leafy(83, 1.12, { low: .02, clumps: 6, sprays: 6, size: .42 })]
    .map(({ position, normal, uv, shade, index }) => {
      const geometry = new THREE.InstancedBufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 2)); geometry.setIndex(index)
      return geometry
    })
}

export const LEAF = /* glsl */`
/** Linear colour and coverage of a plant surface. shade.x = depth in the crown, shade.y = 1 for bark. */
vec4 leafColour(sampler2D leaves, vec2 uv, vec2 shade) {
  vec4 c = texture2D(leaves, uv);
  if (shade.y > .5) c = vec4(mix(vec3(.050, .036, .025), vec3(.125, .10, .078), fract(sin(floor(uv.x * 17.) * 12.9 + floor(uv.y * 9.) * 4.1) * 437.5)), 1.);
  return vec4(c.rgb * shade.x, c.a);
}`

/** Renders every shape from every angle into two 4 x 4 sheets: colour (as square roots, for precision in the dark greens) and normal. */
export function photograph(renderer, shapes, leaves) {
  const size = 1024, cell = size / CELLS
  const make = () => new THREE.WebGLRenderTarget(size, size, { samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 2 })
  const colour = make(), normal = make(), scene = new THREE.Scene(), camera = new THREE.OrthographicCamera()
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { uLeaves: { value: leaves }, uNormals: { value: 0 } },
    vertexShader: 'attribute vec2 aShade; varying vec2 vLeaf, vShade; varying vec3 vN; void main() { vLeaf = uv; vShade = aShade; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D uLeaves; uniform float uNormals; varying vec2 vLeaf, vShade; varying vec3 vN; ${LEAF}
      void main() { vec4 c = leafColour(uLeaves, vLeaf, vShade); if (c.a < .4) discard; gl_FragColor = vec4(uNormals > .5 ? normalize(vN) * .5 + .5 : sqrt(c.rgb), 1.); }`,
  })
  const target = renderer.getRenderTarget(), auto = renderer.autoClear, tint = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha()
  renderer.autoClear = true; renderer.setClearColor(0x000000, 0)
  for (const [picture, normals] of [[colour, 0], [normal, 1]]) {
    material.uniforms.uNormals.value = normals; picture.scissorTest = true
    shapes.forEach((shape, row) => ANGLES.forEach((angle, column) => {
      const plain = new THREE.BufferGeometry(); for (const name of ['position', 'normal', 'uv', 'aShade']) plain.setAttribute(name, shape.getAttribute(name))
      plain.setIndex(shape.index)
      const mesh = new THREE.Mesh(plain, material); mesh.frustumCulled = false; scene.add(mesh)
      const w = WIDTHS[row] * .53, h = (Math.cos(angle) + Math.sin(angle) * WIDTHS[row]) * .52
      Object.assign(camera, { left: -w, right: w, top: h, bottom: -h, near: .1, far: 8 }); camera.updateProjectionMatrix()
      camera.position.set(0, .5 + Math.sin(angle) * 4, Math.cos(angle) * 4); camera.lookAt(0, .5, 0)
      picture.viewport.set(column * cell, row * cell, cell, cell); picture.scissor.copy(picture.viewport)
      renderer.setRenderTarget(picture); renderer.render(scene, camera); scene.remove(mesh)
    }))
  }
  renderer.setRenderTarget(target); renderer.autoClear = auto; renderer.setClearColor(tint, alpha)
  material.dispose()
  return { colour: colour.texture, normal: normal.texture, dispose() { colour.dispose(); normal.dispose() } }
}
