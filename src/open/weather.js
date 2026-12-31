// Rain, thunderstorms and snow. The drops live in a box that travels with the camera; the sky, the light and the haze follow `cover`.
import * as THREE from 'three'
import { clamp, smoothstep } from './core/noise.js'

export const WEATHER = { auto: 'Changing', clear: 'Clear', rain: 'Rain', storm: 'Storm', snow: 'Snow' }
const LOOK = { clear: { cover: 0, fall: 0 }, cloudy: { cover: .55, fall: 0 }, rain: { cover: .8, fall: .6 }, storm: { cover: 1, fall: 1 }, snow: { cover: .72, fall: .85 } }
const NORTH = -1080 // North of this line, or high up, rain comes down as snow.
/** 0..1: how much of the warm sea air one feels here. In it snow never falls, and bad weather is mostly just clouds. */
export const warmth = (x, z) => smoothstep(1130, 1290, z) * (1 - smoothstep(-420, -160, x))
const BOX = 32, DROPS = { low: 5000, medium: 11000, high: 16000 }

const vertexShader = `
  attribute vec4 seed; uniform vec3 uEye, uDrift, uLean; uniform float uAmount, uSnow, uTime, uScale; varying float vShow;
  void main() {
    vec3 p = seed.xyz * ${BOX}. + uDrift * (.85 + .3 * seed.w); if (uSnow > .5) p.xz += sin(uTime * (.6 + seed.w) + seed.yx * 40.) * .5;
    p = mod(p - uEye, ${BOX}.) - ${BOX / 2}.;
    float d = length(p); vShow = step(fract(seed.w * 7.31), uAmount) * smoothstep(${BOX / 2}., ${BOX / 4}., d) * smoothstep(.7, 1.8, d);
    #ifdef STREAK
      p += uLean * position.y;
    #endif
    vec4 q = viewMatrix * vec4(p + uEye, 1.); gl_Position = projectionMatrix * q; if (vShow <= 0.) gl_Position = vec4(0., 0., 9., 1.);
    #ifndef STREAK
      gl_PointSize = clamp((.03 + .04 * seed.w) * 2. * uScale / max(.5, -q.z), 1.5, 26.);
    #endif
  }`
const fragmentShader = `
  uniform vec3 uTint; varying float vShow;
  void main() {
    float a = vShow;
    #ifndef STREAK
      float d = length(gl_PointCoord * 2. - 1.); if (d > 1.) discard; a *= smoothstep(1., .35, d) * .9;
    #else
      a *= .42;
    #endif
    gl_FragColor = vec4(uTint, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

/** ground(x, z): height of the land. play(name, options). */
export function createWeather({ scene, map, quality = 'medium', play = () => {}, random = Math.random }) {
  const uniforms = { uEye: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uLean: { value: new THREE.Vector3() }, uAmount: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 }, uScale: { value: 700 }, uTint: { value: new THREE.Color(1, 1, 1) } }
  const max = DROPS.high, seeds = new Float32Array(max * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = random()
  const line = new THREE.InstancedBufferGeometry(); line.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 0], 3)); line.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
  const dots = new THREE.BufferGeometry(); dots.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3)); dots.setAttribute('seed', new THREE.BufferAttribute(seeds, 4))
  const make = defines => new THREE.ShaderMaterial({ defines, uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false })
  const rain = new THREE.LineSegments(line, make({ STREAK: 1 })), snow = new THREE.Points(dots, make({})); for (const part of [rain, snow]) { part.frustumCulled = false; part.renderOrder = 970; part.visible = false; scene.add(part) }
  const bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9.6, 12), fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide })); bolt.visible = false; bolt.frustumCulled = false; bolt.renderOrder = 955; scene.add(bolt)
  const state = { mode: 'auto', now: 'clear', cover: 0, fall: 0, snow: 0, flash: 0, left: 150 + random() * 120 }, thunder = []
  let next = 5
  function setQuality(q) { line.instanceCount = DROPS[q] || DROPS.medium; dots.setDrawRange(0, DROPS[q] || DROPS.medium) } setQuality(quality)
  function set(mode, at = null) { if (!(mode in WEATHER)) return; state.mode = mode; state.now = mode === 'auto' ? 'clear' : mode; state.left = 120 + random() * 160; if (at !== null) { state.cover = LOOK[state.now].cover; state.fall = LOOK[state.now].fall } }
  /** A crooked line of light from the clouds to the ground, with a few branches. */
  function strike(eye) {
    const a = random() * 6.283, r = 420 + random() * 900, x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r, foot = map.heightAt(clamp(x, -2000, 2000), clamp(z, -2000, 2000)), top = Math.max(foot, eye.y) + 620 + random() * 200, position = []
    const sx = -Math.sin(a), sz = Math.cos(a), wide = 1 + r / 700, piece = (p, q, w) => { const u = [p[0] + sx * w, p[1], p[2] + sz * w], v = [p[0] - sx * w, p[1], p[2] - sz * w], s = [q[0] + sx * w, q[1], q[2] + sz * w], t = [q[0] - sx * w, q[1], q[2] - sz * w]; position.push(...u, ...v, ...s, ...v, ...t, ...s) }
    const run = (from, down, steps, w) => { let p = from; for (let i = 0; i < steps; i++) { const j = down / steps, q = [p[0] + sx * (random() - .5) * j * 1.3, p[1] - j, p[2] + sz * (random() - .5) * j * 1.3]; piece(p, q, w * (1 - i / steps * .4)); if (w > 1 && random() < .22) run(q, j * (2 + random() * 3), 4, w * .45); p = q } }
    run([x, top, z], top - foot + 4, 16, 1.5 * wide); bolt.geometry.dispose(); bolt.geometry = new THREE.BufferGeometry(); bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    state.flash = 1; thunder.push({ left: r / 340, near: clamp(700 / r, .3, 1), side: Math.cos(a) })
  }
  /** eye: the camera. velocity: how fast it moves, so that drops slant towards a fast car. light: brightness of the day, 0..1. */
  function update(dt, eye, velocity, { night = 0, scale = 700, sheltered = false } = {}) {
    if (state.mode === 'auto' && (state.left -= dt) < 0) { const list = state.now === 'clear' ? ['cloudy', 'cloudy', 'rain'] : state.now === 'cloudy' ? ['clear', 'rain', 'storm'] : ['cloudy', 'clear']; state.now = list[Math.floor(random() * list.length) % list.length]; state.left = state.now === 'clear' ? 200 + random() * 240 : 80 + random() * 110 }
    const want = LOOK[state.now], warm = warmth(eye.x, eye.z), cold = warm < .5 && (state.now === 'snow' || eye.z < NORTH || eye.y > 330) ? 1 : 0, k = 1 - Math.exp(-dt * .35)
    state.cover += (want.cover * (1 - warm * .55) - state.cover) * k; if (cold !== state.snow && state.fall < .04) state.snow = cold; const dry = state.mode === 'auto' ? 1 : state.now === 'snow' ? 1 : .55, goal = cold === state.snow ? want.fall * (1 - warm * dry) : 0; state.fall += (goal - state.fall) * (1 - Math.exp(-dt * (goal ? .5 : 1.6)))
    const above = 1 - smoothstep(600, 760, eye.y), amount = sheltered || state.fall < .02 ? 0 : state.fall * above, u = uniforms
    rain.visible = amount > 0 && !state.snow; snow.visible = amount > 0 && !!state.snow; u.uAmount.value = amount; u.uSnow.value = state.snow; u.uTime.value += dt; u.uEye.value.copy(eye); u.uScale.value = scale
    const fall = state.snow ? 1.7 : 13, wind = state.now === 'storm' ? 4.5 : state.snow ? .9 : 1.6
    u.uDrift.value.x = (u.uDrift.value.x + wind * dt) % 4400; u.uDrift.value.y = (u.uDrift.value.y - fall * dt) % 4400; u.uDrift.value.z = (u.uDrift.value.z + wind * .4 * dt) % 4400
    const length = .055; u.uLean.value.set((velocity.x - wind) * length, (fall + velocity.y) * length, (velocity.z - wind * .4) * length); if (u.uLean.value.length() > 2.4) u.uLean.value.setLength(2.4)
    const tone = (state.snow ? .95 : .72) * (1 - night * .82) * (1 - state.cover * .2) + state.flash * .5; u.uTint.value.setRGB(tone, tone * 1.03, tone * 1.08)
    state.flash = Math.max(0, state.flash - dt * 3.4); bolt.visible = state.flash > .12; bolt.material.opacity = Math.min(1, state.flash * 1.6) * (state.flash > .55 && state.flash < .7 ? .2 : 1)
    if (state.now === 'storm' && state.fall > .5 && (next -= dt) < 0) { next = 4 + random() * 11; strike(eye) }
    for (let i = thunder.length - 1; i >= 0; i--) if ((thunder[i].left -= dt) < 0) { const [{ near, side }] = thunder.splice(i, 1); play('boom', { volume: near * .9, rate: .42 + random() * .15, pan: side * .5 }) }
  }
  return {
    state, set, update, setQuality, strike,
    get wet() { return state.snow ? 0 : state.fall }, get wind() { return state.now === 'storm' ? state.fall : 0 },
    destroy() { for (const part of [rain, snow, bolt]) { scene.remove(part); part.geometry.dispose(); part.material.dispose() } },
  }
}
