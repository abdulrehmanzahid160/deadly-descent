// Asphalt with wear, patches, cracks and all painted markings, computed per pixel so that lines stay sharp and never flicker.
import * as THREE from 'three'
import { FILLET, buildRoads } from './roadGeometry.js'
import { GRASS } from './shared.js'
import { WET_ALPHA, WET_GLSL } from '../wet.js'

export function createRoads({ map, rules, shared, asphalt }) {
  const material = shared.patch(new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'road', {
    uniforms: { uAsphalt: { value: asphalt } },
    vertexPars: 'attribute vec4 aRoad, aPaint, aKind; varying vec4 vRoad; flat varying vec4 vPaint, vKind;',
    normal: '#include <beginnormal_vertex>\nvRoad = aRoad; vPaint = aPaint; vKind = aKind;',
    pars: /* glsl */`
      varying vec4 vRoad; flat varying vec4 vPaint, vKind; uniform sampler2D uAsphalt; ${GRASS} ${WET_GLSL}
      /** Share of a pixel w wide, centred d from the middle of a stripe, that a stripe 2h wide covers. */
      float band(float d, float h, float w) { return clamp((min(d + w * .5, h) - max(d - w * .5, -h)) / w, 0., 1.); }
      float dash(float s, float on, float period, float w) { return band(mod(s, period) - period * .5, on * .5, min(w, period * .9)); }`,
    colour: /* glsl */`
      float lat = vRoad.x, s = vRoad.y, other = vRoad.z, back = vRoad.w, side = abs(lat);
      float halfWide = vKind.x / 10., median = vKind.y / 20., lane = vKind.z / 10., lanes = mod(vKind.w, 16.), town = step(15.5, vKind.w);
      float off = side - halfWide, wLat = max(fwidth(lat), 1e-4), wS = max(fwidth(s), 1e-4), dist = distance(vAt, cameraPosition);
      vec4 macro = macroNoise(vAt.xz), mid = midNoise(vAt.xz);
      vec3 t1 = texture2D(uAsphalt, vec2(lat, s) / 6.7).rgb, t2 = texture2D(uAsphalt, vec2(-lat, s) / 19. + vec2(.37, .11)).rgb;
      vec4 speck = texture2D(uDetail, vAt.xz / 2.9);
      float grain = t1.g;
      // Newer dark asphalt on the highway, older and greyer elsewhere.
      float old = halfWide > 8. ? .25 : town > .5 ? .45 : .8;
      vec3 road = mix(t1, t2, .45) * mix(vec3(1.02, 1.03, 1.06), vec3(1.72, 1.68, 1.60), old * (.55 + .75 * mid.r));
      float x = (side - median) / lane, inLane = step(0., x) * step(x, lanes), f = fract(x);
      float tracks = (exp(-pow((f - .27) / .105, 2.)) + exp(-pow((f - .73) / .105, 2.))) * inLane;
      road *= 1. + .13 * tracks - .12 * exp(-pow((f - .5) / .10, 2.)) * inLane;
      // Repairs: a darker rectangle in some lanes, sealed round the edge.
      float cell = floor(s / 23.), luck = hash1(vec2(cell, floor(lat / lane) + halfWide));
      float seal = 0., patched = 0.;
      if (luck < .20 + old * .16 && inLane > .5) {
        vec2 q = vec2((f - .5) * lane, mod(s, 23.) - 11.5 - (luck * 40. - 4.)), size = vec2(lane * (.26 + luck * .9), 1.2 + luck * 14.);
        float edge = max(abs(q.x) - size.x, abs(q.y) - size.y) + (mid.b - .5) * .06;
        patched = smoothstep(.03, -.03, edge); seal = smoothstep(.055, .02, abs(edge));
      }
      road *= 1. - patched * .30;
      // Cracks filled with tar wander where noise crosses one level.
      vec2 crackAt = vec2(lat, s);
      float wander = texture2D(uNoise, crackAt / 31.).g, crack = smoothstep(.0075, .0025, abs(wander - .5)) * smoothstep(.45, .62, texture2D(uNoise, crackAt / 87. + .3).r) * smoothstep(90., 30., dist);
      seal = max(seal, crack * (.35 + old * .6));
      float joint = band(side - median - lane, .03, wLat) * step(1.5, lanes) + band(lat, .025, wLat) * step(median, .05);
      road *= 1. - .62 * max(seal, joint * .5);
      float dusty = smoothstep(-.9, .05, off + (mid.b - .5) * .7) * (1. - town * .6);
      vec3 grit = mix(vec3(.155, .14, .115), vec3(.24, .225, .20), mid.g) * (.4 + 1.05 * speck.b);
      road = mix(road, grit * .62, dusty * .55);
      float roadRough = .90 - .13 * tracks - .22 * seal - .06 * patched;

      // Paint.
      float centre = 0., white = 0., line = .075;
      if (vPaint.x > 2.5) centre = band(side - .27, line, wLat);
      else if (vPaint.x > 1.5) centre = band(lat, line, wLat);
      else if (vPaint.x > .5) centre = band(lat, line, wLat) * dash(s, 3., 9., wS);
      if (vPaint.y > .5) white = band(side - median - lane, .065, wLat) * dash(s, 3., 12., wS);
      if ((mod(vPaint.z, 2.) > .5 && lat < 0.) || (vPaint.z > 1.5 && lat > 0.)) white = max(white, band(side - median - lanes * lane - .08, .08, wLat));
      if (vPaint.w > .5) {
        bool crossing = vPaint.w > 3.5 || (vPaint.w > 1.5 && vPaint.w < 2.5);
        float arriving = vPaint.w < 2.5 ? lat : -lat, w = max(fwidth(back), 1e-4);
        white = max(white, band(back - (crossing ? 4.95 : .5), .2, w) * step(median + .12, arriving) * step(arriving, median + lanes * lane));
        if (crossing) white = max(white, band(mod(lat + .5, 1.) - .5, .25, wLat) * band(back - 2.5, 1.5, w) * step(side, halfWide - .45));
      }
      float worn = smoothstep(.10, .42, grain * 1.5 + mid.b * .55 - tracks * .10 - .14) * (.72 + .28 * mid.r) * (1. - seal * .7);
      road = mix(road, vec3(.66, .66, .63) * (.82 + .3 * grain), white * worn * .93);
      road = mix(road, vec3(.70, .42, .055) * (.82 + .3 * grain), centre * worn * .95);
      float roadGlow = (white + centre) * worn;
      roadRough = mix(roadRough, .62, roadGlow);

      // Verge: broken asphalt edge, gravel, then grass. Corners between two roads are paved.
      float radius = town > .5 ? ${FILLET.town.toFixed(1)} : ${FILLET.open.toFixed(1)};
      float ragged = (speck.b - .45) * .16 + (mid.b - .5) * .28;
      float paved = smoothstep(.03, -.03, off + ragged - .04);
      if (off > 0. && other < radius && off < radius) paved = max(paved, smoothstep(-.05, .05, length(vec2(radius - off, radius - other)) - radius + ragged * .5));
      paved = max(paved, town * .92);
      vec3 weeds = grassColour(macro, mid) * (.42 + 1.35 * texture2D(uDetail, vAt.xz / 3.7).r);
      grit = mix(grit, weeds, smoothstep(.9, 2.3, off + (mid.b - .5) * 2.4 + (speck.b - .5) * .8) * .85);
      road = mix(grit, road, paved); roadRough = mix(.97, roadRough, paved);
      // Up on the pass snow lies along the edges and thinly between the wheel tracks.
      float cold = smoothstep(181., 200., snowLine(vAt, macro, mid));
      float drift = cold * max(smoothstep(-.75, .35, off + (mid.b - .5) * 1.3), .5 * smoothstep(.58, .80, mid.g + speck.a * .16 - tracks * .28));
      road = mix(road, vec3(.78, .82, .88), drift); roadGlow *= 1. - drift;
      // Rain stands in the wheel tracks and along the gutters, and is thrown off the crown of the road.
      float pool = puddleAt(vAt.xz, tracks * .035 + .09 * smoothstep(-1.6, -.1, off) - .03 * smoothstep(1.2, .2, side), dist) * paved * (1. - drift) * smoothstep(420., 160., dist);
      diffuseColor.rgb = road * (1. - .4 * pool);`,
    roughness: 'float roughnessFactor = mix(mix(clamp(roadRough - drift * .2, .3, 1.), .24, uWet * .8), .04, pool); diffuseColor.rgb *= 1. - uWet * .45;',
    surface: 'normal = toView(tilt(toWorld(normal), slopesAt(vAt.xz / 2.9).ba * mix(.45, .10, paved) * (1. - drift * .8) * (1. - pool) + (pool > .01 ? dropRings(vAt.xz, dist) * pool : vec2(0.))));',
    light: 'reflectedLight.directDiffuse += diffuseColor.rgb * roadGlow * uNight * .16 * exp(-dist / 70.);', // Glass beads in the paint catch a little headlight.
    last: WET_ALPHA('mix(max(pool, .32 * uWet * paved * (1. - drift)), .42 * uWet * paved * (1. - drift), smoothstep(35., 130., dist))'), // Far off, single puddles would flicker.
  })
  const group = new THREE.Group(); group.name = 'roads'
  for (const chunk of buildRoads(map, rules)) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(chunk.position, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(chunk.normal, v => Math.round(v * 127)), 3, true))
    geometry.setAttribute('aRoad', new THREE.Float32BufferAttribute(chunk.road, 4))
    geometry.setAttribute('aPaint', new THREE.BufferAttribute(Uint8Array.from(chunk.paint), 4)); geometry.setAttribute('aKind', new THREE.BufferAttribute(Uint8Array.from(chunk.kind), 4))
    geometry.setIndex(chunk.index)
    const mesh = new THREE.Mesh(geometry, material)
    mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh)
  }
  return { group, destroy() { for (const mesh of group.children) mesh.geometry.dispose(); material.dispose() } }
}
