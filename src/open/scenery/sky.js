// Sky, sun, moon, clouds, haze colours and the one shadow-casting light, all driven by the time of day.
import * as THREE from 'three'
import { clamp, lerp, smoothstep } from '../core/noise.js'
import { CAPTURE_LAYER, HAZE, NOISE, toneMapped } from './shared.js'

// Linear colours at certain hours; everything between is interpolated.
// zenith, haze (horizon), hazeSun (horizon below the sun), light colour, light strength, cloud light, cloud shade, exposure, sky light
const HOURS = [
  [0, [.0055, .0095, .024], [.017, .026, .048], [.030, .040, .062], [.60, .74, 1], .95, [.050, .060, .085], [.012, .016, .028], 1.5, 1.7],
  [4.6, [.007, .013, .034], [.026, .034, .060], [.060, .055, .070], [.60, .74, 1], .6, [.05, .06, .085], [.014, .018, .032], 1.45, 1.6],
  [5.5, [.030, .058, .140], [.20, .19, .25], [.72, .36, .22], [1, .45, .2], 0, [.62, .34, .30], [.10, .10, .15], 1.15, 1.05],
  [6.2, [.075, .140, .310], [.40, .37, .41], [1.35, .68, .33], [1, .52, .26], 1.7, [1.15, .66, .46], [.24, .22, .29], 1.08, 1.2],
  [7, [.095, .200, .440], [.50, .52, .57], [1.35, .92, .56], [1, .76, .50], 3.6, [1.25, 1.02, .82], [.36, .38, .46], 1.02, 1.15],
  [9, [.080, .200, .500], [.50, .61, .73], [.98, .93, .84], [1, .90, .75], 4.4, [1.12, 1.07, 1], [.46, .52, .62], .98, 1],
  [13, [.068, .185, .500], [.48, .62, .78], [.76, .83, .90], [1, .95, .87], 4.8, [1.12, 1.11, 1.08], [.50, .57, .67], .96, 1],
  [16.8, [.080, .195, .480], [.51, .60, .70], [1.06, .92, .74], [1, .88, .70], 4.3, [1.14, 1.05, .93], [.46, .51, .60], .98, 1],
  [18, [.090, .180, .410], [.50, .50, .55], [1.42, .88, .50], [1, .72, .44], 3.8, [1.28, .92, .66], [.36, .36, .44], 1, 1],
  [18.75, [.082, .145, .340], [.44, .39, .45], [1.62, .80, .36], [1, .56, .28], 3.5, [1.38, .76, .48], [.29, .26, .35], 1.12, 1.3],
  [19.4, [.048, .084, .215], [.28, .23, .32], [1.35, .50, .22], [1, .38, .16], 1.1, [1.05, .46, .34], [.17, .15, .23], 1.12, 1.05],
  [20, [.018, .034, .095], [.095, .095, .160], [.46, .19, .15], [1, .3, .12], 0, [.30, .17, .19], [.05, .055, .09], 1.22, 1.15],
  [20.8, [.0065, .0115, .030], [.024, .032, .060], [.055, .050, .070], [.60, .74, 1], .7, [.055, .064, .09], [.014, .018, .032], 1.5, 1.7],
  [24, [.0055, .0095, .024], [.017, .026, .048], [.030, .040, .062], [.60, .74, 1], .95, [.050, .060, .085], [.012, .016, .028], 1.5, 1.7],
]
const SHADOW = { low: { size: 1024, reach: 46 }, medium: { size: 2048, reach: 78 }, high: { size: 2048, reach: 105 } }

const compass = (out, azimuth, elevation) => { const a = azimuth * Math.PI / 180, e = elevation * Math.PI / 180; return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)) }
function sunAt(hours, out) {
  const t = (hours - 5.6) / 14
  return compass(out, 75 + t * 210, t > 0 && t < 1 ? 60 * Math.sin(Math.PI * t) ** 1.25 : -24 * Math.sin(Math.PI * clamp(t > 1 ? (t - 1) * 1.4 : -t * 1.4, 0, 1)))
}
function moonAt(hours, out) {
  const t = ((hours < 12 ? hours + 24 : hours) - 19.4) / 11
  return compass(out, 112 + t * 140, t > 0 && t < 1 ? 46 * Math.sin(Math.PI * t) : -5)
}

export function createSky({ scene, renderer, shared }) {
  const uniforms = {
    ...shared.uniforms,
    uZenith: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uCloudLit: { value: new THREE.Color() }, uCloudShade: { value: new THREE.Color() },
    uCover: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, -1, 0) },
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
    name: 'sky', side: THREE.BackSide, depthWrite: false, uniforms,
    vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      #include <common>
      ${HAZE}
      ${NOISE}
      uniform vec3 uZenith, uGlow, uCloudLit, uCloudShade, uSun, uMoon;
      uniform float uCover;
      varying vec3 vRay;
      float cloudMass(vec2 p) {
        vec2 drift = vec2(uTime * .0011, uTime * .0004);
        return texture2D(uNoise, p * .11 + drift).r * .58 + texture2D(uNoise, p * .31 - drift * .7 + .3).g * .3 + texture2D(uNoise, p * 1.13 + drift).b * .14;
      }
      void main() {
        vec3 d = normalize(vRay);
        float up = max(d.y, 0.), toSun = max(dot(d, uSun), 0.);
        vec3 c = mix(hazeColour(d), uZenith, 1. - exp(-up * 3.6));
        c += uGlow * (pow(toSun, 7.) * .10 + pow(toSun, 48.) * .22 + pow(toSun, 420.) * .9);
        if (d.y > .008) {
          vec2 p = d.xz / (d.y + .13);
          vec2 toward = normalize(uSunDir.xz + 1e-4) * .22;
          float mass = cloudMass(p), ahead = cloudMass(p + toward);
          float cover = smoothstep(mix(.535, .08, uCover), mix(.70, .46, uCover), mass);
          float lit = clamp(.62 + (mass - ahead) * 5. - (mass - .6) * 1.3, 0., 1.);
          vec3 cloud = mix(uCloudShade, uCloudLit, lit) + uGlow * pow(toSun, 9.) * .28 * (1. - cover * .6);
          float wisps = smoothstep(.5, .8, texture2D(uNoise, vec2(p.x * .10 + p.y * .05, p.y * .17 - p.x * .04) + uTime * .0006).a) * .17;
          c = mix(c, mix(uCloudLit, c, .35), wisps * smoothstep(.1, .4, d.y));
          c = mix(c, mix(hazeColour(d), cloud, smoothstep(.0, .22, d.y)), cover * .92 * smoothstep(.015, .11, d.y));
          // Stars behind the clouds, one possible star per small cell of the sphere.
          if (uNight > .01) {
            vec3 q = d * 130., id = floor(q); float h = fract(sin(dot(id, vec3(12.99, 78.23, 37.72))) * 43758.55);
            if (h > .985) { float s = length(fract(q) - .5) ; float shine = (h - .985) * 66.; c += (1. - cover) * uNight * smoothstep(.34, 0., s) * (.12 + shine * shine * 1.1) * (.8 + .2 * sin(uTime * 3. + h * 900.)) * mix(vec3(.75, .85, 1.), vec3(1., .88, .72), fract(h * 731.)) * smoothstep(.02, .2, d.y); }
          }
        }
        float disc = dot(d, uSun);
        c += uGlow * 9. * smoothstep(.99988, .99994, disc) * step(-.02, uSun.y) * (1. - uCover);
        float toMoon = dot(d, uMoon);
        if (toMoon > .99 && uNight > .01) {
          float face = smoothstep(.99982, .99986, toMoon);
          vec3 side = normalize(cross(uMoon, vec3(0., 1., 0.))); vec2 m = vec2(dot(d, side), dot(d, cross(side, uMoon))) * 22.;
          c = mix(c, vec3(1.15, 1.12, 1.02) * (.55 + .6 * texture2D(uNoise, m * .9 + .2).r), face * uNight);
          c += vec3(.10, .13, .19) * uNight * pow(clamp((toMoon - .99) / .01, 0., 1.), 5.) * (1. - face);
        }
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (dither(gl_FragCoord.xy) - .5) / 255.;
      }`,
  }))
  dome.frustumCulled = false; dome.renderOrder = 900; dome.name = 'sky'; dome.matrixAutoUpdate = false
  const light = new THREE.DirectionalLight(0xffffff, 3)
  light.name = 'sun or moon'; light.castShadow = true
  light.shadow.camera.near = 1
  // The same light without shadows, seen only while the surroundings are captured: that can happen before a shadow map exists.
  const captureLight = new THREE.DirectionalLight(0xffffff, 3); captureLight.layers.set(CAPTURE_LAYER)
  dome.layers.enable(CAPTURE_LAYER)
  scene.add(dome, light, light.target, captureLight)
  // Drawn last, so the next frame's plain fog can be matched to how this one is output: straight to the screen or through post-processing.
  dome.onBeforeRender = (_renderer, _scene, camera) => { if (camera.layers.mask & 1) scene.fog.color.copy(renderer.getRenderTarget() ? haze : fogOnScreen) }
  scene.fog = new THREE.FogExp2(0xffffff, .00014)

  const direction = new THREE.Vector3(0, 1, 0), haze = new THREE.Color(), fogOnScreen = new THREE.Color()
  const right = new THREE.Vector3(), up = new THREE.Vector3(), centre = new THREE.Vector3(), ahead = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0)
  let reach = SHADOW.medium.reach, night = 0, hour = -1, clouds = 0, flash = 0
  const grey = new THREE.Color(), CLEAR = shared.uniforms.uHazeDensity.value
  /** Under thick clouds everything loses its colour towards the grey of the clouds, and the sun its strength. */
  function overcast(u) {
    uniforms.uCover.value = clouds; u.uHazeDensity.value = CLEAR * (1 + clouds * clouds * 3.4); scene.fog.density = .00014 * (1 + clouds * clouds * 3.4)
    if (clouds < .003 && !flash) return
    const day = uniforms.uCloudLit.value, k = clouds * .86, light = (day.r + day.g + day.b) / 3 * (.52 - clouds * .16); grey.setRGB(light * .93, light * .98, light * 1.06)
    for (const name of ['uHaze', 'uHazeSun']) u[name].value.lerp(grey, k)
    uniforms.uZenith.value.lerp(grey, k * .9).multiplyScalar(1 - clouds * .3); uniforms.uCloudLit.value.lerp(grey, k).multiplyScalar(1.12); uniforms.uCloudShade.value.lerp(grey, k * .8).multiplyScalar(1 - clouds * .42)
    uniforms.uGlow.value.multiplyScalar(1 - clouds)
    if (flash > 0) { const f = flash * .5; for (const c of [u.uHaze.value, u.uHazeSun.value, uniforms.uZenith.value, uniforms.uCloudLit.value, uniforms.uCloudShade.value]) c.setRGB(c.r + f * .5, c.g + f * .55, c.b + f * .7) }
  }
  return {
    dome, light, direction, uniforms,
    get night() { return night },
    /** Sets colours and light for a time of day. Returns a small number list that describes the light, to detect real changes. */
    setHours(hours) {
      hour = ((hours % 24) + 24) % 24
      let i = 0
      while (HOURS[i + 1][0] <= hour && i < HOURS.length - 2) i++
      const a = HOURS[i], b = HOURS[i + 1], t = smoothstep(0, 1, (hour - a[0]) / (b[0] - a[0])) * .5 + (hour - a[0]) / (b[0] - a[0]) * .5
      const mix = (target, k) => target.setRGB(lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t), lerp(a[k][2], b[k][2], t))
      const u = shared.uniforms
      mix(uniforms.uZenith.value, 1); mix(u.uHaze.value, 2); mix(u.uHazeSun.value, 3); mix(light.color, 4); mix(uniforms.uCloudLit.value, 6); mix(uniforms.uCloudShade.value, 7)
      const strength = lerp(a[5], b[5], t), exposure = lerp(a[8], b[8], t)
      sunAt(hour, uniforms.uSun.value); moonAt(hour, uniforms.uMoon.value)
      const day = hour > 5.5 && hour < 20
      direction.copy(day ? uniforms.uSun.value : uniforms.uMoon.value)
      direction.y = Math.max(direction.y, .055); direction.normalize()
      u.uSunDir.value.copy(direction)
      light.intensity = strength * (1 - clouds * .82) + flash * 1.6
      uniforms.uGlow.value.copy(light.color).multiplyScalar(day ? clamp(strength / 3, 0, 1) * 1.15 : 0)
      u.uSunLow.value = day || hour > 19.9 || hour < 5.6 ? 1 - smoothstep(.2, .62, direction.y) : 0
      overcast(u)
      night = hour > 12 ? smoothstep(19.2, 20.3, hour) : 1 - smoothstep(5.2, 6.2, hour)
      u.uNight.value = night
      renderer.toneMappingExposure = exposure
      scene.environmentIntensity = lerp(a[9], b[9], t)
      // Other people's materials get the average horizon colour as ordinary fog.
      haze.copy(u.uHaze.value).lerp(u.uHazeSun.value, .22)
      fogOnScreen.copy(toneMapped(haze, exposure))
      captureLight.color.copy(light.color); captureLight.intensity = strength * (1 - clouds * .82); captureLight.position.copy(direction).multiplyScalar(100)
      const z = uniforms.uZenith.value
      return [direction.x * 3, direction.y * 3, direction.z * 3, Math.log2(haze.r + .01), Math.log2(haze.b + .01), Math.log2(z.b + .01), Math.log2(strength * (1 - clouds * .82) + .3)]
    },
    /** cover: 0 clear to 1 a dark sky. lightning: 0..1. Counts from the next setHours. */
    setWeather(cover, lightning = 0) { clouds = cover; flash = lightning },
    setQuality(q) {
      const { size, reach: r } = SHADOW[q], { shadow } = light
      reach = r
      if (shadow.mapSize.x !== size) { shadow.mapSize.set(size, size); shadow.map?.dispose(); shadow.map = null }
      shadow.radius = q === 'low' ? 1 : 1.6
    },
    /** Puts the sky round a point; it must enclose whatever camera is about to draw. */
    surround(position, radius) { dome.position.copy(position); dome.scale.setScalar(radius); dome.updateMatrix(); dome.matrixWorldNeedsUpdate = true },
    /** Keeps the shadow map over the player. The centre moves in whole shadow texels, so shadow edges never crawl. */
    follow(focus, camera, groundY) {
      camera.getWorldDirection(ahead); ahead.y = 0
      if (ahead.lengthSq() > 1e-4) ahead.normalize()
      centre.set(focus.x, focus.y, focus.z).addScaledVector(ahead, reach * .5)
      right.crossVectors(Y, direction).normalize(); up.crossVectors(direction, right)
      const { shadow } = light, texel = reach * 2 / shadow.mapSize.x, tall = Math.max(reach * Math.max(direction.y, .42), 20)
      const texelUp = tall * 2 / shadow.mapSize.y, r = centre.dot(right), u = centre.dot(up)
      centre.addScaledVector(right, Math.round(r / texel) * texel - r).addScaledVector(up, Math.round(u / texelUp) * texelUp - u)
      const back = 160 + Math.max(0, focus.y - groundY) * .2, deep = 190 + Math.max(0, focus.y - groundY) / direction.y * 1.15
      light.target.position.copy(centre); light.position.copy(centre).addScaledVector(direction, back)
      const cam = shadow.camera
      if (cam.right !== reach || cam.top !== tall || Math.abs(cam.far - back - deep) > 20) {
        Object.assign(cam, { left: -reach, right: reach, top: tall, bottom: -tall, far: back + deep }); cam.updateProjectionMatrix()
      }
      shadow.bias = -.12 / (cam.far - 1); shadow.normalBias = texel * 1.1
    },
    /** What the shadow map covers: a centre, two axes facing the light, and half sizes along them. */
    shadowBounds: { centre, right, up, get reach() { return reach }, get tall() { return light.shadow.camera.top } },
    destroy() { scene.remove(dome, light, light.target, captureLight); dome.geometry.dispose(); dome.material.dispose(); light.dispose(); scene.fog = null },
  }
}
