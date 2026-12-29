// The few things that move: fountain water, flags and windsocks. Both run in the vertex shader.
import * as THREE from 'three'
import { seeded } from '../core/noise.js'

/** fountains: [{ x, y, z, jets: [{ dx, dz, r (landing distance from the jet), h, n }] }]. */
export function createSpray(fountains, materials) {
  const random = seeded(31), at = [], move = []
  for (const f of fountains) for (const j of f.jets) for (let i = 0; i < j.n; i++) {
    const a = j.a === undefined ? random() * Math.PI * 2 : j.a + (random() - .5) * .16, k = .82 + random() * .3
    at.push(f.x + j.dx, f.y + (j.dy || 0), f.z + j.dz); move.push(Math.cos(a) * j.r * k, j.h * (.9 + random() * .14), Math.sin(a) * j.r * k, random())
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geometry.setAttribute('move', new THREE.Float32BufferAttribute(move, 4))
  geometry.computeBoundingSphere(); geometry.boundingSphere.radius += 8
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: materials.time, uNight: materials.night, uScale: materials.glow.uniforms.uScale }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 move; uniform float uTime, uScale; varying float vFade;
      void main() {
        float rise = sqrt(2. * move.y / 9.8), life = rise * 2.15, t = fract(uTime / life + move.w) * life;
        vec3 p = position + vec3(move.x * t / life, 9.8 * rise * t - 4.9 * t * t, move.z * t / life);
        vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp((.05 + .07 * t / life) * uScale / max(.1, -q.z), 1., 40.);
        vFade = (1. - .6 * t / life) * smoothstep(170., 60., -q.z);
      }`,
    fragmentShader: `uniform float uNight; varying float vFade; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(vec3(.86, .93, .97), vec3(1., .78, .5), uNight * .8) * mix(1., .75, uNight), smoothstep(1., .1, d) * .5 * vFade);
      #include <colorspace_fragment>
    }`,
  })
  const object = new THREE.Points(geometry, material); object.renderOrder = 5
  const centre = geometry.boundingSphere.center
  return { object, update(_, view) { object.visible = fountains.some(f => Math.hypot(view.x - f.x, view.z - f.z) < 170) || view.distanceTo(centre) < 170 }, dispose() { geometry.dispose(); material.dispose() } }
}

/** flags: [{ x, y, z, length, r0, r1, heading, colors }]. With r1 it is a windsock (a tapering tube), otherwise a flat flag of height r0. */
export function createCloth(flags, materials) {
  const pos = [], along = [], colour = [], index = []
  const vert = (f, s, y, z, c) => { const cs = Math.cos(f.heading), sn = Math.sin(f.heading); pos.push(f.x + s * f.length * sn - z * cs, f.y + y, f.z - s * f.length * cs - z * sn); along.push(s, f.heading, f.r1 ? .35 : 1); const k = new THREE.Color(c); colour.push(k.r, k.g, k.b); return pos.length / 3 - 1 }
  for (const f of flags) {
    const steps = 10, ring = f.r1 ? 8 : 1
    for (let i = 0; i < steps; i++) for (let j = 0; j < ring; j++) {
      const c = f.colors[f.r1 ? Math.floor(i / 2) % f.colors.length : Math.min(f.colors.length - 1, Math.floor(i / steps * f.colors.length))]
      const p = (s, k) => { if (!f.r1) return vert(f, s, k ? 0 : -f.r0, 0, c); const r = f.r0 + (f.r1 - f.r0) * s, a = k / ring * Math.PI * 2; return vert(f, s, Math.sin(a) * r, Math.cos(a) * r, c) }
      const a = p(i / steps, j), b = p((i + 1) / steps, j), d = p((i + 1) / steps, j + 1), e = p(i / steps, j + 1); index.push(a, b, d, a, d, e)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('along', new THREE.Float32BufferAttribute(along, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3)); geometry.setIndex(index); geometry.computeVertexNormals()
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = materials.time
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 along; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wave = sin(along.x * 7. - uTime * 6. + position.x) * along.x * .22 * along.z;
        transformed += vec3(cos(along.y), 0., sin(along.y)) * wave; transformed.y -= along.x * along.x * .28 * (1. + .3 * sin(uTime * 1.7));`)
  }
  const object = new THREE.Mesh(geometry, material); object.castShadow = false
  return { object, update() {}, dispose() { geometry.dispose(); material.dispose() } }
}
