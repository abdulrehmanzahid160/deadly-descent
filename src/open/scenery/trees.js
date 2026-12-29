// Draws the woods: solid trees close by, one card per tree beyond, and one card per tree in the shadow map.
import * as THREE from 'three'
import { smoothstep } from '../core/noise.js'
import { CAPTURE_LAYER, GRASS, upload } from './shared.js'
import { ANGLES, CELLS, LEAF, WIDTHS, photograph, plantShapes } from './plants.js'
import { makeFoliage } from './textures.js'

const LEVEL = { low: { near: 40, far: 1000, density: .55 }, medium: { near: 64, far: 1650, density: .95 }, high: { near: 95, far: 2300, density: 1 } }
const CARDS = 42000, SOLID = 420, SHADOWS = 7000, STRIDE = 8, BUSH_RANGE = 230
const between = i => ((ANGLES[i] + ANGLES[i + 1]) / 2).toFixed(3), wide = i => WIDTHS[i].toFixed(3), angle = i => ANGLES[i].toFixed(3)

/** Picks the photograph for a view direction and spans a card facing it. Used by the visible cards and by the shadow cards. */
const CARD = /* glsl */`
attribute vec4 aTree, aLook;
varying vec2 vCard; varying vec3 vRight, vUp, vToward; varying float vTint;
vec3 spanCard(vec3 toward, float grow) {
  float species = floor(aLook.w), wide = species < .5 ? ${wide(0)} : species < 1.5 ? ${wide(1)} : species < 2.5 ? ${wide(2)} : ${wide(3)};
  float rise = asin(clamp(toward.y, -1., 1.)) + (aLook.y - .5) * .14;
  float frame = rise < ${between(0)} ? 0. : rise < ${between(1)} ? 1. : rise < ${between(2)} ? 2. : 3.;
  float angle = frame < .5 ? ${angle(0)} : frame < 1.5 ? ${angle(1)} : frame < 2.5 ? ${angle(2)} : ${angle(3)};
  float mirror = fract(aLook.y * 7.3) > .5 ? 1. : -1., h = aTree.w * grow;
  vToward = toward; vRight = normalize(cross(vec3(0., 1., 0.), toward) + vec3(1e-5, 0., 0.)); vUp = cross(toward, vRight); vRight *= mirror;
  vCard = (vec2(frame, species) + position.xy * .5 + .5) / ${CELLS.toFixed(1)}; vTint = aLook.y;
  return aTree.xyz + vec3(0., h * .5, 0.) + vRight * position.x * wide * .53 * h * aLook.z + vUp * position.y * (cos(angle) + sin(angle) * wide) * .52 * h;
}`
const FINISH = /* glsl */`
/** Varies the green from tree to tree and dusts high trees with snow. */
vec3 finish(vec3 c, vec3 n, float tint) {
  c *= mix(vec3(.80, .86, .86), vec3(1.22, 1.12, .84), tint);
  vec4 macro = macroNoise(vAt.xz), mid = midNoise(vAt.xz);
  return mix(c, vec3(.60, .65, .72), smoothstep(158., 200., snowLine(vAt, macro, mid)) * smoothstep(.12, .75, n.y + tint * .3 - .15));
}`

/** plan: the result of plantForest(). */
export function createTrees({ shared, colliders, plan }) {
  const leaves = makeFoliage(shared.anisotropy), shapes = plantShapes(), pictures = photograph(shared.renderer, shapes, leaves)
  // uReach: solid trees up to x, cards up to y, share of trees drawn z.
  const uniforms = { uLeaves: { value: leaves }, uColours: { value: pictures.colour }, uNormals: { value: pictures.normal }, uReach: { value: new THREE.Vector4() } }
  const buffer = capacity => { const b = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * STRIDE), STRIDE); b.setUsage(THREE.DynamicDrawUsage); return b }
  const attach = (geometry, b) => { geometry.setAttribute('aTree', new THREE.InterleavedBufferAttribute(b, 4, 0)); geometry.setAttribute('aLook', new THREE.InterleavedBufferAttribute(b, 4, 4)); geometry.instanceCount = 0; return geometry }
  const card = () => {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    return g
  }

  const solidMaterial = shared.patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .4, alphaToCoverage: true }), 'tree', {
    uniforms,
    vertexPars: 'attribute vec4 aTree, aLook; attribute vec2 aShade; uniform vec4 uReach; varying vec2 vLeaf, vShade; varying float vTint, vFade; varying vec3 vOut;',
    normal: `float turnC = cos(aLook.x), turnS = sin(aLook.x);
      vec3 objectNormal = vec3(normal.x * turnC - normal.z * turnS, normal.y, normal.x * turnS + normal.z * turnC);
      vOut = objectNormal; vLeaf = uv; vShade = aShade; vTint = aLook.y; vFade = clamp((distance(aTree.xyz, uEye) - uReach.x + 7.) / 7., 0., 1.);`,
    position: `vec3 transformed = position * aTree.w; transformed.xz *= aLook.z;
      transformed.xz = vec2(transformed.x * turnC - transformed.z * turnS, transformed.x * turnS + transformed.z * turnC);
      float bend = position.y * position.y * aTree.w * .011, flutter = (1. - aShade.y) * length(position.xz) * .05 * aTree.w;
      transformed.x += bend * sin(uTime * 1.1 + aTree.x * .06 + aTree.z * .04) + flutter * sin(uTime * 3.1 + position.y * 40. + aLook.x * 9.);
      transformed.z += bend * .6 * sin(uTime * .83 + aTree.z * .07) + flutter * .6 * sin(uTime * 2.7 + position.x * 50.);
      transformed += aTree.xyz;`,
    pars: `uniform sampler2D uLeaves; varying vec2 vLeaf, vShade; varying float vTint, vFade; varying vec3 vOut; ${GRASS} ${LEAF} ${FINISH}`,
    colour: `if (dither(gl_FragCoord.xy) < vFade) discard; // Cross-fades with the card of the same tree.
      vec4 leaf = leafColour(uLeaves, vLeaf, vShade); vec3 outward = normalize(vOut);
      diffuseColor = vec4(finish(leaf.rgb, outward, vTint), leaf.a);`,
    surface: 'normal = toView(normalize(outward + uSunDir * .38 * (1. - vShade.y)));', // Leaning the normal to the sun stands in for light passing through leaves.
  })
  const solids = shapes.map(shape => { const b = buffer(SOLID), mesh = new THREE.Mesh(attach(shape, b), solidMaterial); mesh.frustumCulled = false; mesh.receiveShadow = true; return { mesh, b, count: 0 } })

  const cards = buffer(CARDS)
  const cardMaterial = shared.patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .42, alphaToCoverage: true }), 'tree-card', {
    uniforms,
    vertexPars: `uniform vec4 uReach; varying float vFade; ${CARD}`,
    normal: 'vec3 objectNormal = vec3(0., 1., 0.);',
    position: `float away = distance(aTree.xyz, uEye), thin = smoothstep(220., uReach.y * .8, away);
      float keep = uReach.z * mix(1., .30, thin), range = aLook.w >= 3. ? ${BUSH_RANGE.toFixed(1)} : uReach.y;
      float grow = clamp((keep - fract(aLook.w)) / .1, 0., 1.) * (1. - smoothstep(range * .82, range, away)) * mix(1., 1.22, thin);
      vFade = clamp((away - uReach.x + 7.) / 7., 0., 1.);
      vec3 transformed = grow < .02 || vFade <= 0. ? vec3(0., -9999., 0.) : spanCard(normalize(cameraPosition - aTree.xyz - vec3(0., aTree.w * .5, 0.)), grow);`,
    pars: `uniform sampler2D uColours, uNormals; varying vec2 vCard; varying vec3 vRight, vUp, vToward; varying float vTint, vFade; ${GRASS} ${FINISH}`,
    colour: `if (dither(gl_FragCoord.xy) >= vFade) discard;
      vec4 picture = texture2D(uColours, vCard); float solid = max(picture.a, .04);
      vec3 seen = texture2D(uNormals, vCard).xyz / solid * 2. - 1.; vec3 outward = normalize(vRight * seen.x + vUp * seen.y + vToward * seen.z);
      vec3 leaf = picture.rgb / solid; vec2 texel = fwidth(vCard) * 1024.;
      diffuseColor = vec4(finish(leaf * leaf, outward, vTint), picture.a * (1. + .22 * clamp(log2(max(texel.x, texel.y)), 0., 5.)));`, // Small mipmaps lose coverage; give it back.
    surface: 'normal = toView(normalize(outward + uSunDir * .38));',
  })
  const cardMesh = new THREE.Mesh(attach(card(), cards), cardMaterial)
  cardMesh.frustumCulled = false; cardMesh.receiveShadow = true; cardMesh.layers.enable(CAPTURE_LAYER)

  // Shadow cards face the light. In the picture itself they collapse to nothing.
  const shade = buffer(SHADOWS), hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, alphaTest: .5 })
  hidden.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = vec4(0., 0., 0., 1.);') }
  hidden.customProgramCacheKey = () => 'scenery-hidden'
  const shadowMesh = new THREE.Mesh(attach(card(), shade), hidden), shadowMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: .5 })
  shadowMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, { uSunDir: shared.uniforms.uSunDir })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uSunDir; ${CARD}`).replace('#include <begin_vertex>', 'vec3 transformed = spanCard(uSunDir, 1.);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uColours; varying vec2 vCard;').replace('#include <map_fragment>', 'diffuseColor.a = texture2D(uColours, vCard).a;')
  }
  shadowMaterial.customProgramCacheKey = () => 'scenery-tree-shadow'
  shadowMesh.customDepthMaterial = shadowMaterial; shadowMesh.castShadow = true; shadowMesh.frustumCulled = false
  const group = new THREE.Group(); group.name = 'trees'
  group.add(...solids.map(s => s.mesh), cardMesh, shadowMesh)

  const trunks = plan.trunks.map(t => colliders.addCircle({ x: t.x, z: t.z, r: t.r, minY: t.y - 1, maxY: t.y + t.h * .8, tag: 'tree' }))
  const { data, chunks } = plan, sphere = new THREE.Sphere(), visible = []
  const lastEye = new THREE.Vector3(1e9, 0, 0), lastLook = new THREE.Vector3(), lastLight = new THREE.Vector3(1e9, 0, 0)
  let level = LEVEL.medium
  const keepAt = d => level.density * (1 - .7 * smoothstep(220, level.far * .8, d)), nearness = (a, b) => a.away - b.away

  /** Fills the card and solid-tree buffers for an eye point. Without a frustum, cards in every direction and no solid trees. */
  function select(eye, frustum, far = level.far) {
    let count = 0
    visible.length = 0
    for (const s of solids) s.count = 0
    for (const chunk of chunks) {
      const dx = Math.max(0, Math.abs(chunk.x - eye.x) - 64), dz = Math.max(0, Math.abs(chunk.z - eye.z) - 64), dy = Math.max(0, eye.y - chunk.maxY, chunk.minY - eye.y), away = Math.hypot(dx, dy, dz)
      if (away > far) continue
      if (frustum) { sphere.center.set(chunk.x, (chunk.minY + chunk.maxY) / 2, chunk.z); sphere.radius = 98 + (chunk.maxY - chunk.minY) / 2; if (!frustum.intersectsSphere(sphere)) continue }
      chunk.away = away; visible.push(chunk)
    }
    visible.sort(nearness) // Near first, so that hidden trees are rejected early.
    const copy = (start, amount) => { amount = Math.min(amount, CARDS - count); if (amount > 0) { cards.array.set(data.subarray(start * STRIDE, (start + amount) * STRIDE), count * STRIDE); count += amount } }
    const reach = level.near + 4
    for (const chunk of visible) {
      copy(chunk.start, Math.ceil(chunk.treeCount * Math.min(1, keepAt(chunk.away) + .01)))
      if (chunk.away < BUSH_RANGE) copy(chunk.start + chunk.treeCount, chunk.count - chunk.treeCount)
      if (chunk.away < reach && frustum) for (let k = chunk.start; k < chunk.start + chunk.count; k++) {
        const o = k * STRIDE
        if (Math.hypot(data[o] - eye.x, data[o + 1] - eye.y, data[o + 2] - eye.z) > reach) continue
        const h = data[o + 3], solid = solids[Math.floor(data[o + 7])]
        sphere.center.set(data[o], data[o + 1] + h / 2, data[o + 2]); sphere.radius = h * .75 + 3
        if (solid.count < SOLID && frustum.intersectsSphere(sphere)) { solid.b.array.set(data.subarray(o, o + STRIDE), solid.count * STRIDE); solid.count++ }
      }
    }
    cardMesh.geometry.instanceCount = count; upload(cards, count, STRIDE)
    for (const s of solids) { s.mesh.geometry.instanceCount = s.count; s.mesh.visible = s.count > 0; upload(s.b, s.count, STRIDE) }
  }
  function selectShadows({ centre, right, up, reach, tall }) {
    let count = 0
    const across = reach + 5, along = tall + 14, span = Math.hypot(reach, tall / Math.max(.12, shared.uniforms.uSunDir.value.y)) + 90
    for (const chunk of chunks) {
      if (Math.abs(chunk.x - centre.x) > span || Math.abs(chunk.z - centre.z) > span) continue
      for (let k = chunk.start; k < chunk.start + chunk.count && count < SHADOWS; k++) {
        const o = k * STRIDE, dx = data[o] - centre.x, dy = data[o + 1] - centre.y, dz = data[o + 2] - centre.z
        if (Math.abs(dx * right.x + dy * right.y + dz * right.z) > across || Math.abs(dx * up.x + dy * up.y + dz * up.z) > along) continue
        shade.array.set(data.subarray(o, o + STRIDE), count * STRIDE); count++
      }
    }
    shadowMesh.geometry.instanceCount = count; upload(shade, count, STRIDE)
  }
  return {
    group,
    /** For the captured surroundings; call update with force afterwards. */
    capture(from) { select(from, null, 1100) },
    update({ eye, look, frustum, force }) {
      if (force || eye.distanceToSquared(lastEye) > 9 || look.dot(lastLook) < .9994) { select(eye, frustum); lastEye.copy(eye); lastLook.copy(look) }
      if (force || shared.shadow.centre.distanceToSquared(lastLight) > 9) { selectShadows(shared.shadow); lastLight.copy(shared.shadow.centre) }
    },
    setQuality(q) { level = LEVEL[q]; uniforms.uReach.value.set(level.near, level.far, level.density, 0) },
    destroy() {
      for (const shape of trunks) colliders.remove(shape)
      for (const mesh of group.children) { mesh.geometry.dispose(); mesh.material.dispose() }
      shadowMaterial.dispose(); pictures.dispose(); leaves.dispose()
    },
  }
}
