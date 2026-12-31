// Close to the camera: tufts of grass and flowers that wrap round the viewer, and boulders with moss and snow.
import * as THREE from 'three'
import { seeded, noise2 } from '../core/noise.js'
import { placeRocks } from './placement.js'
import { GRASS, upload } from './shared.js'
import { HEIGHTS } from './terrain.js'
import { makeTufts } from './textures.js'

const TUFTS = { low: 0, medium: 9000, high: 16000 }, NEAR_FIELD = 34, FAR_FIELD = 104 // Two square fields that follow the camera: dense, and wide.
const ROCK_VIEW = { low: 110, medium: 170, high: 240 }

/** Grass costs the processor nothing: every tuft finds its own place, height and colour in the vertex shader. */
export function createGrass({ shared }) {
  const rng = seeded(88), count = TUFTS.high, geometry = new THREE.InstancedBufferGeometry(), position = [], uv = [], index = []
  for (let k = 0; k < 2; k++) { const a = k * 1.5708 + .3, c = Math.cos(a) * .5, s = Math.sin(a) * .5, b = k * 4; position.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1); index.push(b, b + 1, b + 2, b, b + 2, b + 3) }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index)
  const seeds = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) seeds.set([rng(), rng(), rng(), i % 5 < 2 ? 0 : 1], i * 4)
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4))
  const tufts = makeTufts()
  const material = shared.patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .35, alphaToCoverage: true }), 'grass', {
    uniforms: { ...shared.terrain, uTufts: { value: tufts } },
    vertexPars: `attribute vec4 aSeed; uniform sampler2D uSurface, uEdge, uNoise; varying vec2 vTuft; varying vec3 vBase; varying float vKind; ${HEIGHTS} ${GRASS}`,
    normal: 'vec3 objectNormal = vec3(0., 1., 0.);',
    position: `float field = aSeed.w < .5 ? ${NEAR_FIELD.toFixed(1)} : ${FAR_FIELD.toFixed(1)};
      vec2 at = (fract(aSeed.xy - uEye.xz / field) - .5) * field + uEye.xz;
      vec4 facts = texture2D(uSurface, (at + 2052.) / 4104.); float edge = texture2D(uEdge, at / 4096. + .5).r * 32. - 4.;
      vec4 macro = macroNoise(at), mid = midNoise(at);
      float y = groundHeight(at), away = distance(vec3(at.x, y, at.y), uEye);
      // None on roads, lawns (facts.z < 0), on sand (facts.w > 1), in woods, on the beach, in snow or on steep ground.
      float tall = (1. - smoothstep(field * .30, field * .48, away)) * smoothstep(2.3, 3.6, edge + aSeed.z - .5) * step(-.02, facts.z) * (1. - smoothstep(.25, .7, facts.z + (mid.b - .5) * .3))
        * smoothstep(17.3, 18.4, y) * (1. - smoothstep(150., 182., y)) * step(dot(facts.xy, facts.xy), .3) * step(facts.w, 1.15);
      vKind = floor(clamp(mid.g * 3.2 - .5 + (aSeed.z - .5) * 1.3, 0., 2.99)); if (fract(aSeed.z * 13.7) < .16 * smoothstep(.42, .68, mid.r)) vKind = 3.;
      float size = .55 + fract(aSeed.z * 5.3) * .55, turn = aSeed.z * 39.;
      vec3 blades = vec3(position.x * cos(turn) - position.z * sin(turn), position.y, position.x * sin(turn) + position.z * cos(turn)) * vec3(1.25, .78, 1.25) * size;
      blades.y *= tall; blades.xz += position.y * tall * .09 * vec2(sin(uTime * 1.9 + at.x * .35), cos(uTime * 1.6 + at.y * .4));
      vec3 transformed = tall < .03 ? vec3(0., -9999., 0.) : vec3(at.x, y - .03, at.y) + blades;
      vTuft = vec2((uv.x + vKind) / 4., uv.y * .98 + .01); vBase = grassColour(macro, mid);`,
    pars: 'uniform sampler2D uTufts; varying vec2 vTuft; varying vec3 vBase; varying float vKind;',
    colour: `vec4 blade = texture2D(uTufts, vTuft); vec3 petals = fract(vBase.g * 61.) > .5 ? vec3(.78, .76, .70) : fract(vBase.r * 97.) > .5 ? vec3(.74, .52, .06) : vec3(.36, .22, .58);
      diffuseColor = vec4(mix(mix(vBase, vec3(.24, .20, .09), blade.g * .42) * (.25 + 1.75 * blade.r), petals * (.4 + .75 * blade.r), smoothstep(.4, .8, blade.b)), blade.a);`,
    surface: 'normal = toView(normalize(vec3(0., 1., 0.) + uSunDir * .25));',
  })
  const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'grass'
  return { group: mesh, setQuality(q) { geometry.instanceCount = TUFTS[q]; mesh.visible = TUFTS[q] > 0 }, destroy() { geometry.dispose(); material.dispose(); tufts.dispose() } }
}

/** A lump of rock: a sphere cut flat by random planes, then roughened. */
function boulder(seed) {
  const geometry = new THREE.IcosahedronGeometry(1, 3), p = geometry.attributes.position, rng = seeded(seed)
  const cuts = Array.from({ length: 13 }, () => { const z = rng() * 2 - 1, a = rng() * 6.283, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a), .60 + rng() * .27] })
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    for (const [a, b, c, d] of cuts) { const over = a * x + b * y + c * z - d; if (over > 0) { x -= a * over; y -= b * over; z -= c * over } }
    const k = 1 + noise2(x * 3.1 + seed, z * 3.1 + y * 2.3) * .05
    p.setXYZ(i, x * k * 1.12, y * k * .82, z * k)
  }
  geometry.deleteAttribute('uv'); geometry.computeVertexNormals()
  return geometry
}
export function createRocks({ map, rules, shared, colliders }) {
  const rocks = placeRocks(map, rules), CAPACITY = 900, STRIDE = 6
  const material = shared.patch(new THREE.MeshLambertMaterial(), 'rock', {
    vertexPars: 'attribute vec4 aRock; attribute vec2 aTurn; varying vec3 vOut; varying float vTint;',
    normal: 'float turnC = cos(aTurn.x), turnS = sin(aTurn.x); vec3 objectNormal = vec3(normal.x * turnC - normal.z * turnS, normal.y, normal.x * turnS + normal.z * turnC); vOut = objectNormal; vTint = aTurn.y;',
    position: 'vec3 transformed = aRock.xyz + vec3(position.x * turnC - position.z * turnS, position.y + .34, position.x * turnS + position.z * turnC) * aRock.w;',
    pars: `varying vec3 vOut; varying float vTint; ${GRASS}`,
    colour: `vec3 n = normalize(vOut); vec2 flatUv = abs(n.y) > .6 ? vAt.xz : abs(n.x) > abs(n.z) ? vAt.zy : vAt.xy;
      vec4 macro = macroNoise(vAt.xz), mid = midNoise(vAt.xz); float grain = texture2D(uDetail, flatUv / 3.1).g, broad = texture2D(uNoise, flatUv / 5.3).g;
      vec3 c = mix(vec3(.12, .112, .10), vec3(.30, .285, .255), broad * .7 + vTint * .4) * (.5 + grain);
      c = mix(c, vec3(.075, .088, .026) * (.6 + grain), smoothstep(.5, .85, n.y + broad * .55 - .25) * .75);
      c = mix(c, vec3(.62, .665, .73), smoothstep(172., 196., snowLine(vAt, macro, mid)) * smoothstep(.35, .7, n.y + (grain - .5) * .4));
      diffuseColor.rgb = c;`,
    surface: 'normal = toView(normalize(n + slopesAt(flatUv / 3.1).rgr * .22));',
  })
  const group = new THREE.Group(); group.name = 'rocks'
  const kinds = [3, 8].map(seed => {
    const geometry = new THREE.InstancedBufferGeometry().copy(boulder(seed)), b = new THREE.InstancedInterleavedBuffer(new Float32Array(CAPACITY * STRIDE), STRIDE); b.setUsage(THREE.DynamicDrawUsage)
    geometry.setAttribute('aRock', new THREE.InterleavedBufferAttribute(b, 4, 0)); geometry.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(b, 2, 4)); geometry.instanceCount = 0
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh)
    return { mesh, b, count: 0 }
  })
  const shapes = rocks.filter(r => r.r > .7).map(r => colliders.addCircle({ x: r.x, z: r.z, r: r.r * .86, minY: r.y - 1, maxY: r.y + r.r * 1.05, tag: 'rock' }))
  const last = new THREE.Vector3(1e9, 0, 0), lastLook = new THREE.Vector3(), sphere = new THREE.Sphere()
  let view = ROCK_VIEW.medium
  return {
    group,
    update({ eye, look, frustum, force }) {
      if (!force && eye.distanceToSquared(last) < 9 && look.dot(lastLook) > .9994) return
      last.copy(eye); lastLook.copy(look)
      for (const kind of kinds) kind.count = 0
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i], reach = view * (.35 + r.r), dx = r.x - eye.x, dz = r.z - eye.z, kind = kinds[i & 1]
        if (dx * dx + dz * dz > reach * reach || kind.count === CAPACITY) continue
        sphere.center.set(r.x, r.y, r.z); sphere.radius = r.r * 1.3 + 14 // Room for the shadows of rocks just out of sight.
        if (frustum.intersectsSphere(sphere)) { kind.b.array.set([r.x, r.y, r.z, r.r, r.angle, r.tint], kind.count * STRIDE); kind.count++ }
      }
      for (const { mesh, b, count } of kinds) { mesh.geometry.instanceCount = count; mesh.visible = count > 0; upload(b, count, STRIDE) }
    },
    setQuality(q) { view = ROCK_VIEW[q] },
    destroy() { for (const { mesh } of kinds) mesh.geometry.dispose(); material.dispose(); for (const shape of shapes) colliders.remove(shape) },
  }
}
