// A mushroom cloud made of soft particles that all move in the vertex shader. Used far away on the horizon and on the drone picture.
import * as THREE from 'three'

/** size: metres of a cloud at full height. uTime runs in seconds since the flash; speed stretches it. */
export function createCloud({ size = 1000, count = 1500, hazy = 0 } = {}) {
  const seed = new Float32Array(count * 4), position = new Float32Array(count * 3)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, size * .5, 0), size * 1.2)
  const uniforms = { uTime: { value: 0 }, uFade: { value: 1 }, uScale: { value: 700 }, uSize: { value: size }, uDay: { value: 1 }, uHaze: { value: new THREE.Color(.6, .7, .8) }, uHazy: { value: hazy } }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 seed; uniform float uTime, uScale, uSize, uFade; varying vec3 vLook; varying float vAlpha, vTurn;
      void main() {
        float t = uTime, rise = 1. - exp(-t / 9.), grow = 1. - exp(-t / 14.), a = seed.x * 6.2832; vec3 p; float r, hot, lit;
        if (seed.w < .62) { // The cap: a ring that keeps rolling outward over the top and in below.
          float f = seed.y * 6.2832 - t * .55 / (1. + t * .05), R = uSize * (.05 + .19 * grow), m = uSize * (.05 + .12 * grow) * sqrt(seed.z);
          p = vec3((R + m * cos(f)) * cos(a), uSize * (.06 + .74 * rise) + m * .82 * sin(f), (R + m * cos(f)) * sin(a));
          p.y += uSize * .05 * grow * (1. - length(p.xz) / (uSize * .4)); r = uSize * (.045 + .06 * grow) * (.7 + seed.w);
          lit = .5 + .5 * sin(f); hot = exp(-t / 7.) * (1.15 - .5 * seed.z) + .5 * exp(-t / 13.) * (1. - lit);
        } else if (seed.w < .86) { // The stem.
          float h = seed.y; p = vec3(cos(a + t * .1), 0., sin(a + t * .1)) * uSize * (.028 + .05 * pow(1. - h, 3.) + .035 * h * h) * (.5 + .7 * seed.z) * (.5 + grow);
          p.y = uSize * (.02 + .72 * rise) * h; r = uSize * (.03 + .03 * grow); lit = .45 + .3 * seed.z; hot = exp(-t / 6.) * (.5 + .5 * h);
        } else { // Dust racing out over the ground.
          float out_ = 1. - exp(-t / 5.); p = vec3(cos(a), 0., sin(a)) * uSize * (.03 + .5 * out_ * (.55 + .45 * seed.y)); p.y = uSize * .03 * seed.z * (.4 + grow); r = uSize * (.03 + .05 * out_); lit = .55; hot = exp(-t / 2.); }
        p += uSize * .012 * sin(vec3(seed.y, seed.z, seed.x) * 40. + t * .7);
        vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(2. * r * uScale / max(1., -q.z), 1., 900.);
        vLook = vec3(hot, lit, seed.z); vTurn = seed.x * 6.28 + t * .05; vAlpha = uFade * smoothstep(0., .6, t) * (seed.w < .86 ? .62 : .3 * exp(-t / 30.));
      }`,
    fragmentShader: `
      uniform float uDay, uHazy; uniform vec3 uHaze; varying vec3 vLook; varying float vAlpha, vTurn;
      void main() {
        vec2 c = gl_PointCoord * 2. - 1.; float d = length(c); if (d > 1.) discard;
        vec2 q = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * c;
        float lump = .72 + .28 * sin(q.x * 6. + sin(q.y * 5.) * 1.6) * sin(q.y * 6.4 + 1.);
        vec3 smoke = mix(vec3(.13, .11, .1), vec3(.74, .67, .6), clamp(vLook.y * .85 - c.y * .3 + (lump - .72) * .9 - .06, 0., 1.)) * mix(.16, 1., uDay);
        vec3 fire = mix(vec3(1.7, .3, .03), vec3(3.6, 2.2, .9), clamp(vLook.x * 1.3 - .3, 0., 1.)) * clamp(vLook.x * 1.6, 0., 1.);
        vec3 colour = mix(smoke, uHaze, uHazy) + fire * lump;
        gl_FragColor = vec4(colour, vAlpha * smoothstep(1., .25, d) * lump);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const object = new THREE.Points(geometry, material); object.renderOrder = 950; object.visible = false
  return { object, uniforms, dispose() { geometry.dispose(); material.dispose() } }
}
