// The sea: open water to the horizon, turquoise over the sand, with waves that break along the beach.
import * as THREE from 'three'
import { shoreAt } from '../core/sea.js'
import { HAZE, NOISE } from './shared.js'
import { HEIGHTS } from './terrain.js'
import { makeRipples } from './textures.js'

const REACH = 12600, ROWS = [-34, 40, 260, 1100, 3400, 7600] // Rows of the sheet: metres south of the waterline.

export function createSea({ map, shared }) {
  const { sea } = map, ripples = makeRipples(), xs = [], position = [], index = []
  for (let x = -REACH; x <= 4000; x += x > -2600 && x < 400 ? 40 : 240) xs.push(x)
  const across = ROWS.length + 1
  xs.forEach((x, i) => {
    const z = shoreAt(x)
    for (const row of ROWS) position.push(x, 0, Math.min(REACH, z + row)); position.push(x, 0, REACH)
    if (i) for (let j = 0; j < across - 1; j++) { const a = (i - 1) * across + j, b = a + across; index.push(a, a + 1, b, b, a + 1, b + 1) }
  })
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setIndex(index)
  const material = new THREE.ShaderMaterial({
    name: 'sea', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    uniforms: { ...shared.uniforms, uHeights: shared.terrain.uHeights, uRipples: { value: ripples } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
      #include <common>
      ${HAZE} ${NOISE} ${HEIGHTS}
      uniform sampler2D uRipples; uniform samplerCube uAround; uniform vec3 uLight, uSkyLight; varying vec3 vAt;
      void main() {
        // On the map the depth comes from the ground itself; beyond it the water is simply deep.
        vec2 p = vAt.xz; bool here = max(abs(p.x), abs(p.y)) < 2040.;
        float deep = here ? vAt.y - groundHeight(p) : 12.;
        if (deep < -.05) discard;
        vec3 ray = vAt - cameraPosition; float dist = length(ray); vec3 view = ray / dist;
        vec2 wind = vec2(.45, -.9) * uTime;
        vec2 r1 = texture2D(uRipples, p / 23. + wind * .02).rg - .5, r2 = texture2D(uRipples, vec2(p.y, -p.x) / 8.1 + wind * .034).rg - .5, r3 = texture2D(uRipples, p / 97. - wind * .007).rg - .5, r4 = texture2D(uRipples, p.yx / 410. + wind * .0016).rg - .5;
        float gust = .45 + .9 * texture2D(uNoise, p / 530. + wind * .0009).r, still = smoothstep(.1, 1.6, deep);
        float calm = 1. - .72 * smoothstep(300., 3000., dist); // Far away the small waves run together.
        vec2 slope = ((r1 * .22 + r2 * .11) * calm + r3 * .20 + r4 * .14) * gust * (.35 + .65 * still);
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        float facing = max(dot(-view, n), 0.), mirror = .02 + .98 * pow(1. - facing, 5.); mirror = min(mirror, .72);
        // Open sky above the horizon; the captured picture only high up, where no hills are in it.
        vec3 bounce = reflect(view, normalize(vec3(slope.x * .6, 1., slope.y * .6))); bounce.y = abs(bounce.y);
        vec3 above = normalize(vec3(bounce.x, max(bounce.y, .34), bounce.z));
        vec3 around = mix(hazeColour(bounce), textureLod(uAround, vec3(-above.x, above.yz), 1.5).rgb, smoothstep(.02, .42, bounce.y));
        vec3 shallow = vec3(.070, .330, .300), blue = vec3(.007, .078, .120);
        vec3 body = mix(shallow, blue, 1. - exp(-max(deep, 0.) * .26)) * (.86 + .3 * texture2D(uNoise, p / 760.).g);
        vec3 c = mix(body * (uLight * max(uSunDir.y, .1) * .30 + uSkyLight * .9), around, mirror);
        vec3 h = normalize(uSunDir - view), fine = normalize(vec3(slope.x * 1.8 + r2.y * .12, 1., slope.y * 1.8 - r2.x * .12));
        c += uLight * (pow(max(dot(fine, h), 0.), 700.) * 7. + pow(max(dot(n, h), 0.), 110.) * .16) * (.05 + mirror * 1.3);
        // Waves come in from the open water, break over the sand and run up the beach.
        float out1 = deep / .055, rag = texture2D(uNoise, p / 46.).r, lace = texture2D(uNoise, p / 6.1 + wind * .03).g * .6 + texture2D(uNoise, p.yx / 2.3 - wind * .02).r * .5;
        float phase = out1 / 15. + uTime * .13 + rag * 1.5, crest = fract(phase), set = .55 + .45 * sin(floor(phase) * 2.4 + p.x * .013);
        float breaker = smoothstep(.0, .10, crest) * smoothstep(.62, .12, crest) * smoothstep(30., 9., out1) * smoothstep(.2, 2., out1) * set;
        float lap = deep - .035 - .045 * sin(uTime * .75 + rag * 5. + p.x * .03);
        float edge = smoothstep(.12, .03, abs(lap - .05)) * .8;
        float foam = here ? clamp(max(breaker * smoothstep(.34, .72, lace + breaker * .22), edge * smoothstep(.2, .62, lace + .12)), 0., 1.) * (1. - smoothstep(500., 1500., dist) * .7) : 0.;
        c = mix(c, uLight * .26 * max(uSunDir.y, .15) + uSkyLight * .85, foam * .9);
        float alpha = clamp(smoothstep(-.03, .22, lap) * (.46 + mirror * .6) + smoothstep(.25, 2.8, deep) * .56 + foam, 0., 1.);
        c = applyHaze(c, ray);
        // The sheet ends far out; there it has the colour of the air.
        c = mix(c, hazeColour(view), smoothstep(3500., 11000., dist));
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const group = new THREE.Mesh(geometry, material)
  group.position.y = sea.y; group.name = 'sea'; group.renderOrder = -1 // Before the glass and the lights in front of it.
  return { group, update() {}, setQuality() {}, destroy() { geometry.dispose(); material.dispose(); ripples.dispose() } }
}
