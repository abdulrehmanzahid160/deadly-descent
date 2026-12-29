// Mirror Lake: depth-tinted water with ripples, captured surroundings as its reflection, and sun glitter.
import * as THREE from 'three'
import { clamp } from '../core/noise.js'
import { HAZE, NOISE } from './shared.js'
import { dataTexture, makeRipples } from './textures.js'

export function createLake({ map, shared }) {
  const { lake } = map, wide = lake.rx * 1.45, deep = lake.rz * 1.5, W = 192, H = 128, data = new Uint8Array(W * H)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) data[j * W + i] = clamp((lake.y - map.terrainAt(lake.x + ((i + .5) / W * 2 - 1) * wide, lake.z + ((j + .5) / H * 2 - 1) * deep) + 1) / 8 * 255, 0, 255)
  const depth = dataTexture(data, W, H, { format: THREE.RedFormat, wrap: THREE.ClampToEdgeWrapping, mipmaps: false }), ripples = makeRipples()
  const material = new THREE.ShaderMaterial({
    name: 'lake', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    // shared.uniforms holds uAround (captured cube), uLight (sun or moon colour x strength) and uSkyLight, kept up to date by index.js.
    uniforms: { ...shared.uniforms, uDepth: { value: depth }, uRipples: { value: ripples } },
    vertexShader: 'varying vec3 vAt; varying vec2 vPlace; void main() { vPlace = uv; vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.); }',
    fragmentShader: /* glsl */`
      #include <common>
      ${HAZE} ${NOISE}
      uniform sampler2D uDepth, uRipples; uniform samplerCube uAround; uniform vec3 uLight, uSkyLight; varying vec3 vAt; varying vec2 vPlace;
      void main() {
        float deep = texture2D(uDepth, vPlace).r * 8. - 1.;
        if (deep < -.06) discard;
        vec3 ray = vAt - cameraPosition; float dist = length(ray); vec3 view = ray / dist;
        vec2 p = vAt.xz, wind = vec2(.8, .6) * uTime;
        vec2 r1 = texture2D(uRipples, p / 19. + wind * .017).rg - .5, r2 = texture2D(uRipples, vec2(p.y, -p.x) / 7.3 + wind * .031).rg - .5, r3 = texture2D(uRipples, p / 71. - wind * .006).rg - .5;
        float calm = .35 + .9 * texture2D(uNoise, p / 290. + wind * .0009).r;
        vec2 slope = (r1 * .16 + r2 * .10 + r3 * .13) * calm;
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        float facing = max(dot(-view, n), 0.), mirror = .02 + .98 * pow(1. - facing, 5.);
        vec3 bounce = reflect(view, normalize(vec3(slope.x * .55, 1., slope.y * .55))); bounce.y = max(bounce.y, .004);
        vec3 around = textureLod(uAround, vec3(-bounce.x, bounce.yz), .8 + 1.2 * smoothstep(20., 400., dist)).rgb;
        vec3 body = mix(vec3(.060, .150, .125), vec3(.006, .034, .045), 1. - exp(-max(deep, 0.) * .55));
        vec3 c = mix(body * (uLight * max(uSunDir.y, .1) * .32 + uSkyLight), around, mirror);
        vec3 h = normalize(uSunDir - view), fine = normalize(vec3(slope.x * 2.1 + r2.y * .12, 1., slope.y * 2.1 - r2.x * .12));
        c += uLight * (pow(max(dot(fine, h), 0.), 900.) * 9. + pow(max(dot(n, h), 0.), 130.) * .22) * (.05 + mirror * 1.4);
        // A thin line of foam runs up the beach and back.
        float lap = deep + .05 * sin(uTime * .9 + p.x * .11 + p.y * .07) + (r1.x + r2.y) * .16;
        float foam = smoothstep(.13, .05, abs(lap - .07)) * .35;
        c = mix(c, (uLight * .28 + uSkyLight) * .8, foam);
        float alpha = clamp(smoothstep(-.03, .5, lap) * (.62 + mirror * .5) + smoothstep(.4, 2.2, deep) * .5 + foam, 0., 1.);
        gl_FragColor = vec4(applyHaze(c, ray), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const group = new THREE.Mesh(new THREE.PlaneGeometry(wide * 2, deep * 2).rotateX(-Math.PI / 2), material)
  // Row 0 of the depth texture is the north edge, so v has to grow southwards.
  const uv = group.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  group.position.set(lake.x, lake.y, lake.z); group.name = 'lake'
  return { group, update() {}, setQuality() {}, destroy() { group.geometry.dispose(); material.dispose(); depth.dispose(); ripples.dispose() } }
}
