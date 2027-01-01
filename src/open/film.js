// The picture after the scene is drawn: wet ground mirrors what stands on it, and fast things leave a motion blur.
// One full-screen step reads the finished picture and its depth. The mirror amount comes in the alpha channel (see wet.js).
import * as THREE from 'three'
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { WET } from './wet.js'

const MOVERS = 10 // Vehicles whose own movement is known, so that they stay sharp while the road rushes past.
const STEPS = { medium: { rays: 14, grow: 1.5, taps: 6 }, high: { rays: 28, grow: 1.25, taps: 10 } }

const fragmentShader = /* glsl */`
  precision highp float;
  uniform sampler2D tColour, tDepth; uniform mat4 uBack, uNow, uBefore; uniform vec3 uEye; uniform vec2 uSize, uRange; uniform float uBlur, uWetNow, uTick, uDay; uniform int uCount;
  uniform vec4 uBox[${MOVERS}], uHalf[${MOVERS}], uMove[${MOVERS}];
  varying vec2 vUv;
  float noiseAt(vec2 p) { return fract(52.9829189 * fract(dot(p + uTick * 5.588, vec2(.06711056, .00583715)))); }
  /** Point relative to the eye: whole world coordinates are too coarse for a graphics card. */
  vec3 pointAt(vec2 uv, float depth) { vec4 p = uBack * vec4(vec3(uv, depth) * 2. - 1., 1.); return p.xyz / p.w; }
  float metres(float depth) { float z = depth * 2. - 1.; return 2. * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x)); }
  vec3 screen(vec3 p, out float w) { vec4 q = uNow * vec4(p, 1.); w = q.w; return q.xyz / q.w * .5 + .5; }

  /** The picture as rough ground shows it: smaller copies of it, drawn out upwards. */
  vec3 soft(vec2 uv, float rough, float t) {
    float lod = mix(.7, clamp(1.6 + log2(1. + t) * .55, 0., 4.5), rough), tall = rough * .035;
    vec3 c = min(textureLod(tColour, uv, lod).rgb, vec3(9.)); if (rough < .05) return c;
    return (c * 2. + min(textureLod(tColour, uv + vec2(0., tall), lod + .6).rgb, vec3(9.)) + min(textureLod(tColour, uv - vec2(0., tall), lod + .6).rgb, vec3(9.))) * .25;
  }
  /** What the ground at p mirrors. rough: 0 a puddle, 1 damp asphalt, where lights become long streaks. a: how sure. */
  vec4 mirror(vec3 p, vec3 dir, float rough, float start) {
    float t = start, last = 0., w; vec3 s;
    for (int i = 0; i < RAYS; i++) {
      s = screen(p + dir * t, w);
      if (w < .1 || s.x < 0. || s.x > 1. || s.y < 0. || s.y > 1.) return vec4(0.);
      float there = metres(texture2D(tDepth, s.xy).x), gap = w - there;
      if (gap > 0.) {
        if (gap > .6 + (t - last) * 1.6) { last = t; t = t * GROW + .12; continue; } // Passes behind something near.
        float a = last, b = t;
        for (int k = 0; k < 6; k++) { float m = (a + b) * .5; s = screen(p + dir * m, w); if (w > metres(texture2D(tDepth, s.xy).x)) b = m; else a = m; }
        vec2 edge = smoothstep(vec2(0.), vec2(.08, .06), s.xy) * smoothstep(vec2(1.), vec2(.92, .8), s.xy);
        return vec4(soft(s.xy, rough, t), edge.x * edge.y * smoothstep(150., 60., t));
      }
      last = t; t = t * GROW + .12;
    }
    // Nothing in the way: the sky or the mountains, where this direction ends, if that is in the picture.
    vec4 q = uNow * vec4(dir, 0.); if (q.w < .01) return vec4(0.); s.xy = q.xy / q.w * .5 + .5;
    vec2 edge = smoothstep(vec2(0.), vec2(.08, .06), s.xy) * smoothstep(vec2(1.), vec2(.92, .8), s.xy);
    return vec4(soft(s.xy, max(rough, .3), 30.), .85 * edge.x * edge.y * smoothstep(60., 200., metres(texture2D(tDepth, s.xy).x)));
  }
  vec2 ripple(vec2 p) { return vec2(sin(p.x * 3.1 + p.y * 1.7 + uTick * .11) + sin(p.y * 5.3 - p.x * 2.2), sin(p.y * 2.9 - p.x * 1.3 + uTick * .09) + sin(p.x * 4.7 + p.y * 2.6)); }

  vec3 litAt(vec2 uv) { return textureLod(tColour, uv, 0.).rgb; }
  void main() {
    vec4 here = textureLod(tColour, vUv, 0.); float depth = texture2D(tDepth, vUv).x; vec3 p = pointAt(vUv, depth), colour = here.rgb; float noise = noiseAt(gl_FragCoord.xy), wet = clamp(-here.a / 8., 0., 1.);
    if (wet > .02 && uWetNow > .02) {
      vec3 ray = normalize(p), up = vec3(0., 1., 0.); float still = smoothstep(.34, .8, wet), rough = 1. - still, far = length(p);
      vec2 r = ripple(p.xz + uEye.xz) * .003;
      vec3 n = normalize(vec3(r.x, 1., r.y)), dir = reflect(ray, n); dir.y = max(dir.y, .004);
      float glance = pow(1. - clamp(-ray.y, 0., 1.), 4.), share = mix(.05, .74, glance) * mix(.68, 1., still) * smoothstep(0., .25, wet) * mix(.25, 1., smoothstep(130., 45., far));
      if (share > .015) { vec4 m = mirror(p + up * .02, dir, rough, .12 + far * .006); colour = mix(colour, m.rgb * mix(.8, 1., still), m.a * share); }
    }
    #ifdef TAPS
    if (uBlur > 0.) {
      vec3 before = p;
      for (int i = 0; i < uCount; i++) {
        vec3 d = p - uBox[i].xyz; float s = sin(uBox[i].w), c = cos(uBox[i].w); vec3 q = vec3(d.x * c + d.z * s, d.y, d.z * c - d.x * s); // q.x to the right, q.z backwards.
        if (abs(q.x) < uHalf[i].x && q.y > .1 - q.z * uHalf[i].w && q.y < uHalf[i].y && abs(q.z) < uHalf[i].z) { float a = uMove[i].w; before = uBox[i].xyz + uMove[i].xyz + vec3(d.x * cos(a) - d.z * sin(a), d.y, d.x * sin(a) + d.z * cos(a)); break; }
      }
      vec4 was = uBefore * vec4(before, 1.);
      if (was.w > .1) {
        vec2 v = (vUv - (was.xy / was.w * .5 + .5)) * uBlur; float size = length(v * uSize);
        if (size > 1.2) {
          v *= min(1., uSize.y * .05 / size); vec3 sum = colour; float total = 1., own = metres(depth);
          for (int i = 1; i <= TAPS; i++) {
            vec2 uv = vUv + v * ((float(i) - .5 + (noise - .5)) / float(TAPS) - .5); float there = metres(texture2D(tDepth, uv).x);
            float k = smoothstep(own * .5, own * .75, there); // What is much closer keeps its own edge.
            sum += min(litAt(uv), vec3(20.)) * k; total += k;
          }
          colour = sum / total;
        }
      }
    }
    #endif
    vec2 corner = vUv - .5; colour *= 1. - dot(corner, corner) * .34;
    gl_FragColor = vec4(colour.r >= 0. && colour.g >= 0. && colour.b >= 0. ? min(colour, vec3(60.)) : vec3(0.), 1.); // One broken pixel would spread in the glow.
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

/** The first step of the chain: draws the scene itself, then works on it. Draws to the screen when it is the only step. */
export class FilmPass extends Pass {
  constructor(scene, camera, quality = 'medium') {
    super()
    Object.assign(this, { scene, camera, needsSwap: true, blur: true, on: true, strength: .5, fresh: true })
    this.depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    this.world = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: this.depth, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const vectors = () => Array.from({ length: MOVERS }, () => new THREE.Vector4())
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, depthTest: false, depthWrite: false,
      uniforms: {
        tColour: { value: this.world.texture }, tDepth: { value: this.depth }, uBack: { value: new THREE.Matrix4() }, uNow: { value: new THREE.Matrix4() }, uBefore: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
        uSize: { value: new THREE.Vector2(1, 1) }, uRange: { value: new THREE.Vector2(.1, 1000) }, uBlur: { value: 0 }, uWetNow: { value: 0 }, uTick: { value: 0 }, uDay: { value: 1 }, uCount: { value: 0 }, uBox: { value: vectors() }, uHalf: { value: vectors() }, uMove: { value: vectors() },
      },
    })
    this.quad = new FullScreenQuad(this.material); this.last = { view: new THREE.Matrix4(), projection: new THREE.Matrix4(), eye: new THREE.Vector3(), known: false }; this.seen = new WeakMap(); this.view = new THREE.Matrix4(); this.turn = new THREE.Matrix4()
    this.setQuality(quality)
  }
  setQuality(quality) {
    const { rays, grow, taps } = STEPS[quality] || STEPS.medium, samples = quality === 'high' ? 4 : 2
    Object.assign(this.material.defines, { RAYS: rays, GROW: grow.toFixed(2), TAPS: taps }); this.material.needsUpdate = true
    if (this.world.samples !== samples) { this.world.samples = samples; this.world.dispose(); this.fresh = true }
  }
  setSize(width, height) { this.world.setSize(width, height); this.fresh = true; this.material.uniforms.uSize.value.set(width, height); this.last.known = false }
  /** Where everything was a frame ago. bodies: vehicles nearby; own: the one the player is in; dt: length of the frame. */
  track(bodies, own, dt) {
    const u = this.material.uniforms, { camera, last } = this, eye = camera.matrixWorld.elements, x = eye[12], y = eye[13], z = eye[14]; let n = 0
    camera.updateMatrixWorld()
    const take = body => {
      const was = this.seen.get(body)
      if (!was) this.seen.set(body, { x: body.x, y: body.y, z: body.z, heading: body.heading })
      else { if (n < MOVERS && dt > 0) {
        const dx = body.x - was.x, dy = body.y - was.y, dz = body.z - was.z, d = Math.hypot(body.x - x, body.z - z)
        if (Math.hypot(dx, dy, dz) < 12 && d < 110 && (body === own || Math.hypot(dx, dz) > dt * 1.5)) {
          const pad = body === own ? .5 : .25, turned = Math.atan2(Math.sin(was.heading - body.heading), Math.cos(was.heading - body.heading))
          u.uBox.value[n].set(body.x - x, body.y - y, body.z - z, body.heading); u.uHalf.value[n].set((body.hw || 1) + pad, (body.height || 2.6) + pad + .3, (body.hl || 2.3) + pad, Math.tan(Math.max(-.7, Math.min(.7, body.pitch || 0))))
          u.uMove.value[n++].set(-dx, -dy, -dz, turned)
        }
      } Object.assign(was, { x: body.x, y: body.y, z: body.z, heading: body.heading }) }
    }
    if (own) take(own)
    for (const body of bodies) if (body !== own && Math.abs(body.x - x) < 130 && Math.abs(body.z - z) < 130) take(body)
    u.uCount.value = n
    // Everything is measured from the eye of this frame.
    this.view.copy(camera.matrixWorldInverse); this.view.elements[12] = this.view.elements[13] = this.view.elements[14] = 0
    u.uNow.value.multiplyMatrices(camera.projectionMatrix, this.view); u.uBack.value.copy(u.uNow.value).invert(); u.uEye.value.set(x, y, z); u.uRange.value.set(camera.near, camera.far)
    const jump = Math.hypot(x - last.eye.x, y - last.eye.y, z - last.eye.z), steady = last.known && dt > 0 && jump < Math.max(6, dt * 420)
    u.uBlur.value = this.blur && steady ? this.strength * Math.min(1.6, (1 / 60) / Math.max(dt, 1 / 240)) * 1.15 : 0
    if (steady) { this.turn.copy(last.view); const e = this.turn.elements; e[12] = e[13] = e[14] = 0; u.uBefore.value.makeTranslation(x - last.eye.x, y - last.eye.y, z - last.eye.z).premultiply(this.turn).premultiply(last.projection) }
    last.view.copy(camera.matrixWorldInverse); last.projection.copy(camera.projectionMatrix); last.eye.set(x, y, z); last.known = true
    u.uTick.value = (u.uTick.value + 1) % 64; u.uWetNow.value = WET.uWet.value
  }
  render(renderer, writeBuffer) {
    WET.uFilm.value = 1
    // Only damp ground needs the smaller copies, but a new target has to get them once: without them it reads as black.
    this.world.texture.generateMipmaps = this.fresh || WET.uWet.value > .02; this.fresh = false
    renderer.setRenderTarget(this.world); renderer.render(this.scene, this.camera)
    WET.uFilm.value = 0
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer)
  }
  dispose() { this.world.dispose(); this.depth.dispose(); this.material.dispose(); this.quad.dispose() }
}
