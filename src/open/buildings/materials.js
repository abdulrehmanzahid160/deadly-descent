// Materials shared by all buildings. The solid one reads tiled surfaces from texture arrays, tinted per vertex, so a whole
// town block is one draw call. Glow at night is per vertex too (see GLOW in mesh.js) and is driven by one uniform.
import * as THREE from 'three'
import { makeSurfaces, L } from './textures.js'
import { paintAtlas } from './atlas.js'
import { WET, WET_ALPHA, WET_GLSL } from '../wet.js'

const HEAD_VERTEX = `
attribute vec4 tint; attribute vec4 aux; attribute vec2 tuv;
uniform float uNight, uTime;
varying vec2 vTuv; varying vec3 vTint; flat varying vec3 vAux; varying float vSnow; varying vec4 vGround;
float glowOf() {
  float g = aux.y / 255.; g = g * g * 8.; int m = int(aux.z + .5);
  if (m == 0) return g * uNight;
  if (m == 1) return g;
  if (m == 2) return g * (.06 + .94 * step(fract(uTime * .8), .5));
  if (m == 3) { float s = aux.w / 255.; return s < .66 ? g * smoothstep(s * .9, s * .9 + .3, uNight) : 0.; }
  if (m == 4) return -g * mix(.42, 1., uNight); // Negative: warm room light.
  return g * step(fract(uTime * .7), .08);
}`
// Above SNOW_LINE everything that faces up carries snow: roofs, ledges and trees of the capital, not its cleared streets.
const SNOW_LINE = '238.4'
const BODY_VERTEX = `vSnow = step(${SNOW_LINE}, (modelMatrix * vec4(position, 1.)).y) * smoothstep(.28, .62, normal.y); vTuv = tuv + (int(aux.x + .5) == ${L.water} ? vec2(uTime * .021, sin(uTime * .4) * .03) : vec2(0.)); vTint = pow(tint.rgb, vec3(2.2)); vAux = vec3(aux.x, glowOf(), aux.w); vGround = vec4((modelMatrix * vec4(position, 1.)).xyz, normal.y);`
const HEAD_FRAGMENT = `
uniform sampler2DArray uColour, uSurface; uniform float uNight, uWet;
varying vec2 vTuv; varying vec3 vTint; flat varying vec3 vAux; varying float vSnow; varying vec4 vGround;
${WET_GLSL}
vec4 surfaceTexel; float snowCover;
vec3 roomLight(vec3 c) { return vAux.y < 0. ? c * -vAux.y * vec3(1.12, .9, .66) : c * vAux.y; }
vec3 bumped(vec3 eye, vec3 N, vec2 uv, vec2 m) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B)), k = d == 0. ? 0. : inversesqrt(d);
  return normalize(T * k * m.x + B * k * m.y + N * sqrt(max(.05, 1. - dot(m, m))));
}`

const STONY = `(${['concrete', 'paving', 'asphalt', 'setts', 'deck'].map(name => `abs(vAux.x - ${L[name]}.) < .5`).join(' || ')})`
// Ground that faces the sky, in the open (floors under a roof glow a little) and free of snow.
const RAINED = `
          float open = vAux.y == 0. && ${STONY} ? smoothstep(.96, .995, vGround.w) * (1. - snowCover) : 0., soaked = uWet * open, pool = open > 0. ? puddleAt(vGround.xz, .02, length(vViewPosition)) * open : 0.;
          diffuseColor.rgb *= (1. - .42 * soaked) * (1. - .35 * pool);`

function patch(material, uniforms, kind) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${HEAD_VERTEX}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${BODY_VERTEX}`)
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD_FRAGMENT}`)
    if (kind === 'glass') {
      f = f.replace('#include <map_fragment>', 'diffuseColor.rgb = vTint;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vTint * vAux.y;')
        .replace('#include <opaque_fragment>', `
          vec3 shine = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
          float facing = abs(dot(normalize(vViewPosition), normal)), base = vAux.z / 255. + .5 * pow(1. - facing, 4.);
          float cover = clamp(base + dot(shine, vec3(.3)), .02, 1.);
          gl_FragColor = vec4((shine + totalEmissiveRadiance + (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * base) / cover, cover);`)
    } else {
      f = f.replace('#include <map_fragment>', `
          vec4 texel = texture(uColour, vec3(vTuv, vAux.x));
          surfaceTexel = texture(uSurface, vec3(vTuv, vAux.x));
          ${kind === 'atlas' ? 'diffuseColor.rgb = texel.rgb * vTint;' : 'diffuseColor.rgb = texel.rgb * mix(vTint, vec3(1.), surfaceTexel.b);'}
          ${kind === 'atlas' ? '' : 'snowCover = smoothstep(.25, .6, vSnow * (.7 + .5 * texel.g)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .95) * (.92 + .1 * texel.r), snowCover);'}
          ${kind === 'atlas' ? '' : RAINED}`)
      if (kind === 'atlas') {
        f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(.04, texel.a);')
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = roomLight(surfaceTexel.rgb);')
      } else {
        f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(mix(clamp(texel.a * vAux.z / 128., .04, 1.), .82, snowCover), .26, soaked * .8), .04, pool);')
          .replace('#include <metalnessmap_fragment>', `
          bool distant = vAux.x > ${L.farShutter - .5} && vAux.x < ${L.farModern + .5};
          float metalnessFactor = distant ? 0. : surfaceTexel.a * (1. - snowCover);`)
          .replace('#include <normal_fragment_maps>', 'normal = bumped(-vViewPosition, normal, vTuv, (surfaceTexel.xy * 2. - 1.) * faceDirection * (1. - pool)); if (pool > .01) { vec2 ring = dropRings(vGround.xz, length(vViewPosition)) * pool; normal = normalize(normal - (viewMatrix * vec4(ring.x, 0., ring.y, 0.)).xyz); }')
          .replace('#include <opaque_fragment>', `#include <opaque_fragment>${'\n'}${WET_ALPHA('mix(max(pool, .3 * soaked), .4 * soaked, smoothstep(35., 130., length(vViewPosition)))')}`)
          .replace('#include <emissivemap_fragment>', `
          totalEmissiveRadiance = roomLight(diffuseColor.rgb);
          if (distant) {
            // The stand-in repeats one bay, so vary which rooms are lit by the bay number.
            vec2 bay = floor(vTuv); float s = fract(sin(dot(bay, vec2(12.99, 78.23)) + vTint.r * 40.) * 43758.5);
            totalEmissiveRadiance = vec3(1., .68, .34) * surfaceTexel.a * step(s, .5) * uNight * 1.5;
          }`)
      }
    }
    shader.fragmentShader = f
  }
  material.customProgramCacheKey = () => `buildings-${kind}`
  return material
}

const arrayTexture = (data, size, depth, srgb, anisotropy, repeat = true) => {
  const t = new THREE.DataArrayTexture(data, size, size, depth)
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = anisotropy; t.needsUpdate = true
  return t
}
const canvasTexture = (w, h, paint) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

export function createMaterials(quality) {
  const surfaces = makeSurfaces(), atlas = paintAtlas(), aniso = quality === 'low' ? 2 : quality === 'high' ? 8 : 4
  const night = { value: 0 }, time = { value: 0 }
  const textures = [
    arrayTexture(surfaces.colour, surfaces.size, surfaces.count, true, aniso), arrayTexture(surfaces.surface, surfaces.surfaceSize, surfaces.count, false, 2),
    arrayTexture(atlas.colour, atlas.size, atlas.count, true, aniso, false), arrayTexture(atlas.glow, atlas.glowSize, atlas.count, true, 2, false),
  ]
  // Wide soft falloff with a brighter middle, like a lamp on the ground.
  const pool = canvasTexture(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); [[0, .62], [.2, .46], [.45, .2], [.72, .06], [1, 0]].forEach(([t, a]) => r.addColorStop(t, `rgba(255,255,255,${a})`)); g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.fillStyle = r; g.fillRect(0, 0, w, w) })
  const wire = canvasTexture(64, 64, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(-4, -4); g.lineTo(w + 4, w + 4); g.moveTo(w + 4, -4); g.lineTo(-4, w + 4); g.stroke() })
  wire.wrapS = wire.wrapT = THREE.RepeatWrapping
  textures.push(pool, wire)
  const uniforms = { uColour: { value: textures[0] }, uSurface: { value: textures[1] }, uNight: night, uTime: time, ...WET }
  const pictures = { ...uniforms, uColour: { value: textures[2] }, uSurface: { value: textures[3] } }
  const solid = patch(new THREE.MeshStandardMaterial(), uniforms, 'solid')
  const marks = patch(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), uniforms, 'solid')
  const picture = patch(new THREE.MeshStandardMaterial(), pictures, 'atlas')
  const glass = patch(new THREE.MeshStandardMaterial({ roughness: .04, transparent: true, depthWrite: false, side: THREE.DoubleSide }), uniforms, 'glass')
  const plain = (material, body) => { material.onBeforeCompile = shader => {
    shader.uniforms.uNight = night
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint; attribute vec2 tuv; varying vec2 vTuv; varying vec3 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTuv = tuv; vTint = pow(tint.rgb, vec3(2.2));')
    shader.uniforms.uPicture = { value: material.userData.picture }
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uPicture; uniform float uNight; varying vec2 vTuv; varying vec3 vTint;').replace('#include <map_fragment>', body)
  }; material.customProgramCacheKey = () => `buildings-plain-${body.length}`; return material }
  const light = plain(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, userData: { picture: pool } }), 'diffuseColor.rgb = vTint * texture2D(uPicture, vTuv).rgb * uNight;')
  const fence = plain(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .6, side: THREE.DoubleSide, userData: { picture: wire } }), 'diffuseColor = vec4(vTint, texture2D(uPicture, vTuv).a * .9);')
  const glow = new THREE.ShaderMaterial({
    uniforms: { uNight: night, uTime: time, uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 tint; attribute vec3 look; uniform float uNight, uTime, uScale; varying vec3 vTint;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        float on = mix(uNight, 1., look.z);
        if (look.y > 1.5) on *= step(fract(uTime * .7), .08); else if (look.y > .5) on *= step(fract(uTime * .8), .5);
        float d = max(.1, -p.z), size = look.x * uScale / d;
        // Distant lamps keep a minimum size but fade, so runway lights show from the air.
        vTint = tint * on * clamp(sqrt(size / 3.2), .3, 1.) * smoothstep(3200., 1500., d);
        p.z += min(.5, d * .2); gl_Position = projectionMatrix * p; gl_PointSize = max(size, 3.2);
        if (dot(vTint, vec3(1.)) < .004) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `varying vec3 vTint; void main() { float d = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - d), 2.6) * .55 + smoothstep(.2, .04, d) * .9; gl_FragColor = vec4(vTint * a, 1.);
      #include <colorspace_fragment>
    }`,
  })
  const materials = { solid, marks, atlas: picture, glass, wire: fence, pool: light, glow }
  return { ...materials, night, time, uniforms, dispose() { Object.values(materials).forEach(m => m.dispose()); textures.forEach(t => t.dispose()) } }
}

/** Polished garage floor: a normal tiled floor that also mirrors the hexagon ceiling lights, worked out in the shader. */
export function createPolishedFloor(materials, { ceiling, half, cell }) {
  const m = patch(new THREE.MeshStandardMaterial(), materials.uniforms, 'solid'), base = m.onBeforeCompile
  m.onBeforeCompile = shader => {
    base(shader)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot, vRay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vRay = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSpot, vRay;
      float hexEdge(vec2 p) { p = abs(p); return max(dot(p, vec2(.5, .8660254)), p.x); }
      float hexLines(vec2 p, float w) {
        const vec2 s = vec2(1., 1.7320508); p /= ${cell.toFixed(3)};
        vec2 a = mod(p, s) - s * .5, b = mod(p - s * .5, s) - s * .5; vec2 g = dot(a, a) < dot(b, b) ? a : b;
        return smoothstep(w, 0., .5 - hexEdge(g));
      }`)
      // The sky map knows nothing of the roof overhead, so most of its reflection is taken out.
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= .22;')
      .replace('totalEmissiveRadiance = roomLight(diffuseColor.rgb);', `totalEmissiveRadiance = roomLight(diffuseColor.rgb);
        vec3 ray = normalize(vRay); float up = max(.02, -ray.y), dist = ${ceiling.toFixed(2)} / up;
        vec2 hitAt = vSpot.xz + ray.xz * dist; vec2 inside = smoothstep(vec2(.5), vec2(-.3), abs(hitAt) - vec2(${half.map(v => v.toFixed(2)).join(', ')}));
        float fresnel = .06 + .6 * pow(1. - up, 4.);
        totalEmissiveRadiance += vec3(.93, .97, 1.) * hexLines(hitAt, .09 + dist * .006) * inside.x * inside.y * fresnel * 2.4 * (.8 + .2 * texel.r);`)
  }
  m.customProgramCacheKey = () => 'buildings-floor'
  return m
}
