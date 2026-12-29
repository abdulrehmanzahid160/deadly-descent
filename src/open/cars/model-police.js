// The police car: black and white saloon with a seven-dome light bar. Eight draw calls: body, fittings, lenses, four wheels, glow.
//
//   const car = await loadPoliceModel()        // contract Group, see CONTRACTS.md
//   const next = car.userData.make()           // another independent car; geometry and textures are shared
//   car.userData.setSiren(on, time)            // call every frame while it is on
//   car.userData.headLights.emissiveIntensity  // about .3 by day, 5 at night; the glow follows it
//
// All lamps live in one 'lens' mesh. Its _lamp attribute numbers them, and each car has its own list of brightness levels,
// so a car can flash without a material per lamp.
import * as THREE from 'three'
import { assemble, loadParts, own } from './model-shared.js'

const DIMS = { length: 5.4, width: 1.94, height: 1.66, wheelbase: 2.91, track: 1.632, wheelRadius: .34 }
const WHEEL_Z = [-1.534, 1.376]
const BRAKE = 1, HEAD = 2, REVERSE = 3, DOME = 4, LEVELS = 11
const RED = [1, .035, .02], BLUE = [.03, .16, 1], WARM = [1, .86, .66], WHITE = [.85, .93, 1]

// Which half of the beat, and how far into it, each dome (left to right) flashes. Outer domes lead, inner ones answer.
const BEAT = [[0, 0], [0, .08], [0, 0], [0, .3], [1, 0], [1, .08], [1, 0]]
const pulse = t => { t -= Math.floor(t); return t < .1 || (t > .16 && t < .26) ? 1 : t < .36 ? .22 : 0 }

// Glow quads: [x, y, z, size, colour, source, flat]. Sources: 0 red side, 1 blue side, 2 headlights, 3 brake lights, 4 white dome.
const GLOWS = [
  [-.36, 1.62, .34, 2.4, RED, 0], [.36, 1.62, .34, 2.4, BLUE, 1], [-.5, 1.61, .43, .7, RED, 0], [.5, 1.61, .43, .7, BLUE, 1], [0, 1.61, .13, .8, WHITE, 4],
  [-.66, .71, -2.42, 1.3, WARM, 2], [.66, .71, -2.42, 1.3, WARM, 2], [-.72, .84, 2.5, .9, RED, 3], [.72, .84, 2.5, .9, RED, 3],
  [-2.6, .09, .2, 13, RED, 0, 1], [2.6, .09, .2, 13, BLUE, 1, 1],
]
const GLOW_VERTEX = `
attribute vec4 spot; attribute vec3 tint; attribute float source;
uniform float uGlow[5]; uniform float uNight; varying vec2 vAt; varying vec3 vTint; varying float vVeil;
void main() {
  bool flatOne = spot.w < 0.; float size = abs(spot.w), level = uGlow[int(source + .5)];
  vAt = position.xy * 2.; vVeil = flatOne ? 0. : .8 * (1. - uNight);
  vTint = tint * level * (flatOne ? .8 * uNight : .8 + .2 * uNight);
  vec4 at = modelViewMatrix * vec4(spot.xyz + (flatOne ? vec3(position.x, 0., -position.y) * size : vec3(0.)), 1.);
  if (!flatOne) { at.xyz *= 1. - min(.5, .45 / length(at.xyz)); at.xy += position.xy * size * (.8 + .5 * uNight); }
  gl_Position = level > .001 ? projectionMatrix * at : vec4(2., 2., 2., 0.);
}`
// The veil darkens what lies behind by day, so that red and blue stay readable against a bright sky.
const GLOW_FRAGMENT = `
varying vec2 vAt; varying vec3 vTint; varying float vVeil;
void main() {
  float d = max(0., 1. - length(vAt)), halo = .5 * pow(d, 3.) + .75 * pow(d, 10.);
  gl_FragColor = vec4(vTint * halo, min(1., max(vTint.r, max(vTint.g, vTint.b)) * halo) * vVeil);
  #include <colorspace_fragment>
}`

function glowGeometry() {
  const position = [], spot = [], tint = [], source = [], index = []
  GLOWS.forEach(([x, y, z, size, color, from, flat], i) => {
    for (const [u, v] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { position.push(u, v, 0); spot.push(x, y, z, flat ? -size : size); tint.push(...color); source.push(from) }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const geometry = own(new THREE.BufferGeometry())
  for (const [name, data, n] of [['position', position, 3], ['spot', spot, 4], ['tint', tint, 3], ['source', source, 1]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, n))
  geometry.setIndex(index)
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .8, 0), 10)
  return geometry
}

function lensMaterial(map, levels) {
  const material = own(new THREE.MeshPhysicalMaterial({
    name: 'police-lens', map, roughness: .07, metalness: 0, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.3,
    transparent: true, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, alphaTest: .04,
  }))
  material.onBeforeCompile = shader => {
    shader.uniforms.uLamp = { value: levels }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float _lamp; varying float vLamp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLamp = _lamp;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vLamp; uniform float uLamp[${LEVELS}];`)
      // Squaring part of the colour keeps the pattern of the lens visible while it is lit.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (.35 + diffuseColor.rgb) * uLamp[int(vLamp + .5)];')
  }
  material.customProgramCacheKey = () => 'police-lens'
  return material
}

/** Looks like a material to the code that sets emissiveIntensity, but writes the brightness levels of this car. */
const dial = (value, write) => { write(value); return { get emissiveIntensity() { return value }, set emissiveIntensity(next) { value = next; write(next) } } }

export async function loadPoliceModel() {
  const parts = await loadParts('police.glb')
  const maps = name => { const { map, normalMap, roughnessMap } = parts[name].material; return { map, normalMap, roughnessMap, metalnessMap: roughnessMap, aoMap: roughnessMap } }
  const paint = own(new THREE.MeshPhysicalMaterial({ name: 'police-paint', ...maps('body'), roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.15, side: THREE.DoubleSide }))
  const fittings = own(new THREE.MeshStandardMaterial({ name: 'police-fittings', ...maps('parts'), roughness: 1, metalness: 1, envMapIntensity: 1.1, side: THREE.DoubleSide }))
  const lensMap = parts.lens.material.map, glowShape = glowGeometry()

  function make() {
    const levels = new Float32Array(LEVELS), glow = new Float32Array(5)
    const lens = lensMaterial(lensMap, levels)
    const halo = own(new THREE.ShaderMaterial({
      name: 'police-glow', vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT, uniforms: { uGlow: { value: glow }, uNight: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    }))
    const glare = new THREE.Mesh(glowShape, halo)
    glare.name = 'glow'; glare.renderOrder = 7; glare.visible = false
    const refresh = () => { glare.visible = glow[0] + glow[1] + glow[2] + glow[3] + glow[4] > .001 }
    const lights = {
      brake: dial(.5, v => { levels[BRAKE] = v * 1.1; glow[3] = Math.max(0, v - 1.6) * .2; refresh() }),
      head: dial(.3, v => {
        levels[HEAD] = v * 1.1
        const night = Math.min(1, Math.max(0, (v - .4) / 4.6))
        halo.uniforms.uNight.value = night; glow[2] = night * .6; refresh()
      }),
      reverse: dial(0, v => { levels[REVERSE] = v }),
    }
    const car = assemble({
      dims: DIMS, wheelZ: WHEEL_Z, wheel: parts.wheel, wheelMaterial: fittings, paint, lights,
      body: [[parts.body, paint], [parts.parts, fittings], [parts.lens, lens, false]],
      seat: { x: -.43, y: 1.17, z: .06 }, door: { x: -1.55, z: -.2 },
    })
    car.name = 'police'
    car.add(glare)
    /** Red on the left answers blue on the right; between them the white dome blinks. */
    function setSiren(on, time = 0) {
      const beat = time * 1.9
      for (let i = 0; i < BEAT.length; i++) levels[DOME + i] = on ? pulse(beat + BEAT[i][0] * .5 - BEAT[i][1]) * (i === 3 ? 3 : 2.4) + .15 : .02
      glow[0] = on ? pulse(beat) : 0; glow[1] = on ? pulse(beat + .5) : 0; glow[4] = on ? pulse(beat - .3) * .5 : 0
      refresh()
    }
    setSiren(false)
    Object.assign(car.userData, { setSiren, make, glow: glare })
    return car
  }
  return make()
}
