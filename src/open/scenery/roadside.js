// Guard rails, dry-stone walls, marker posts and signs, merged into square chunks that are hidden when far away.
import * as THREE from 'three'
import { AIRPORT } from '../core/mapData.js'
import { planPosts, planRails, planSigns } from './placement.js'

const CHUNK = 512, VISIBLE = 820
// W-shaped rail: distance towards the road, height above the road.
const BEAM = [[0, .43], [.06, .47], [.06, .52], [.005, .56], [.005, .60], [.06, .64], [.06, .69], [0, .73]]
const PLAIN = { metal: 0, glow: 0 }, STEEL = { metal: .8, glow: 0 }, REFLECTOR = { metal: 0, glow: 1 }, RUBBLE = { metal: -1, glow: 0 }

function chunkStore() {
  const chunks = new Map()
  return {
    all: chunks,
    at(x, z) {
      const i = Math.floor((x + 2048) / CHUNK), j = Math.floor((z + 2048) / CHUNK), id = j * 64 + i
      if (!chunks.has(id)) chunks.set(id, { position: [], normal: [], colour: [], finish: [], uv: [], index: [] })
      return chunks.get(id)
    },
  }
}
/** Adds a four-sided face. Corners run anticlockwise as seen from the front. */
function face(out, corners, normal, colour, { metal, glow }, uv) {
  const base = out.position.length / 3
  corners.forEach((c, i) => { out.position.push(...c); out.normal.push(...normal); out.colour.push(...colour); out.finish.push(metal, glow); out.uv.push(...(uv ? uv[i] : [0, 0])) })
  out.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
}
/** An upright box: width across the heading, depth along it. */
function post(out, x, y0, y1, z, heading, width, depth, colour, finish) {
  const c = Math.cos(heading), s = Math.sin(heading), at = (a, b, y) => [x + c * a + s * b, y, z + s * a - c * b], w = width / 2, d = depth / 2
  const ring = [[-w, -d], [w, -d], [w, d], [-w, d]], normals = [[-s, 0, c], [c, 0, s], [s, 0, -c], [-c, 0, -s]]
  for (let i = 0; i < 4; i++) { const p = ring[i], q = ring[(i + 1) % 4]; face(out, [at(...p, y0), at(...q, y0), at(...q, y1), at(...p, y1)], normals[i], colour, finish) }
  face(out, [at(-w, -d, y1), at(w, -d, y1), at(w, d, y1), at(-w, d, y1)], [0, 1, 0], colour, finish)
}

function drawSigns(signs) {
  const size = 1024, canvas = document.createElement('canvas'); canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d'), placed = new Map()
  let x = 0, y = 0, tall = 0
  const arrow = (px, py, r, way) => {
    ctx.save(); ctx.translate(px, py); ctx.rotate({ up: 0, right: Math.PI / 2, left: -Math.PI / 2 }[way]); ctx.beginPath()
    ctx.moveTo(0, -r); ctx.lineTo(r * .8, -r * .1); ctx.lineTo(r * .28, -r * .1); ctx.lineTo(r * .28, r); ctx.lineTo(-r * .28, r); ctx.lineTo(-r * .28, -r * .1); ctx.lineTo(-r * .8, -r * .1); ctx.fill(); ctx.restore()
  }
  const board = (w, h, fill, line) => { ctx.fillStyle = line; ctx.beginPath(); ctx.roundRect(1, 1, w - 2, h - 2, h * .09); ctx.fill(); ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(6, 6, w - 12, h - 12, h * .07); ctx.fill() }
  const triangle = (r, down) => { ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = i * 2.0944 + (down ? Math.PI / 2 : -Math.PI / 2); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) } ctx.closePath() }
  for (const sign of signs) {
    const key = JSON.stringify([sign.type, sign.label, sign.lines]), scale = sign.type === 'direction' || sign.type === 'place' ? 128 : 160
    if (placed.has(key)) { sign.uv = placed.get(key); continue }
    const w = Math.round(sign.size.w * scale), h = Math.round(sign.size.h * scale)
    if (x + w > size) { x = 0; y += tall + 4; tall = 0 }
    ctx.save(); ctx.translate(x, y); ctx.textBaseline = 'middle'
    if (sign.type === 'direction') {
      board(w, h, '#0d5a3a', '#e9efe9'); ctx.fillStyle = '#f4f6ef'
      const step = (h - 20) / sign.lines.length
      sign.lines.forEach((l, i) => {
        const cy = 10 + step * (i + .5), left = l.arrow === 'left'
        arrow(left ? 44 : w - 44, cy, 24, l.arrow)
        ctx.font = '600 44px "Segoe UI", Arial, sans-serif'; ctx.textAlign = left ? 'left' : 'right'
        ctx.fillText(l.name === AIRPORT.name ? `\u2708\uFE0E ${l.name}` : l.name, left ? 88 : w - 88, cy + 2, w - 116)
      })
    } else if (sign.type === 'place') {
      board(w, h, '#f1f0ea', '#1d2428'); ctx.fillStyle = '#171c20'; ctx.textAlign = 'center'
      sign.lines.forEach((l, i) => { ctx.font = `600 ${l.small ? 32 : 50}px "Segoe UI", Arial, sans-serif`; ctx.fillText(l.name, w / 2, h * (sign.lines.length === 1 ? .52 : i ? .73 : .36), w - 30) })
    } else {
      ctx.translate(w / 2, h / 2); const r = w / 2 - 2
      if (sign.type === 'limit') {
        ctx.fillStyle = '#c3161c'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.fillStyle = '#f5f4f0'; ctx.beginPath(); ctx.arc(0, 0, r * .77, 0, 7); ctx.fill()
        ctx.fillStyle = '#14171a'; ctx.textAlign = 'center'; ctx.font = `700 ${sign.label.length > 2 ? 52 : 66}px "Segoe UI", Arial, sans-serif`; ctx.fillText(sign.label, 0, 4)
      } else if (sign.type === 'chevron') {
        ctx.fillStyle = '#c3161c'; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.fillStyle = '#f5f4f0'
        if (sign.label === 'left') ctx.scale(-1, 1)
        for (const o of [-.62, .18]) { ctx.beginPath(); ctx.moveTo(o * r - r * .3, -r * .8); ctx.lineTo(o * r + r * .05, -r * .8); ctx.lineTo(o * r + r * .5, 0); ctx.lineTo(o * r + r * .05, r * .8); ctx.lineTo(o * r - r * .3, r * .8); ctx.lineTo(o * r + r * .15, 0); ctx.fill() }
      } else {
        const down = sign.type === 'yield'
        ctx.translate(0, down ? -r * .2 : r * .2); ctx.lineJoin = 'round'; ctx.lineWidth = 20; ctx.strokeStyle = '#c3161c'; ctx.fillStyle = '#f5f4f0'; triangle(r * .88, down); ctx.stroke(); ctx.fill()
        if (!down) { ctx.lineWidth = 9; ctx.strokeStyle = '#14171a'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-6, 20); ctx.bezierCurveTo(-30, -2, 28, 0, 4, -26); ctx.stroke() }
      }
    }
    ctx.restore()
    sign.uv = [x / size, y / size, (x + w) / size, (y + h) / size]; placed.set(key, sign.uv)
    x += w + 4; tall = Math.max(tall, h)
  }
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.flipY = false
  return texture
}

const GALVANISED = [.50, .52, .53], STONE = [.34, .32, .29], AMBER = [1, .55, .12], WHITE = [.82, .82, .80], BLACK = [.03, .03, .035]

/** One 4 m length of guard rail from p to q, with its post. Ends dive into the ground. */
function railLength(out, map, p, q, side, i, last) {
  const inward = e => [-Math.cos(e.heading) * side, -Math.sin(e.heading) * side], a = inward(p), b = inward(q)
  if (i > 0) {
    post(out, p.x - a[0] * .06, map.heightAt(p.x, p.z) - .1, p.y + .70, p.z - a[1] * .06, p.heading, .07, .11, [.40, .41, .42], STEEL)
    if (i % 2 === 0) post(out, p.x + a[0] * .035, p.y + .555, p.y + .605, p.z + a[1] * .035, p.heading, .05, .09, AMBER, REFLECTOR)
  }
  const base = out.position.length / 3, rows = BEAM.length
  for (const [e, dir, dy] of [[p, a, i === 0 ? -.62 : 0], [q, b, last ? -.62 : 0]]) for (let k = 0; k < rows; k++) {
    const [d, h] = BEAM[k], before = BEAM[Math.max(0, k - 1)], after = BEAM[Math.min(rows - 1, k + 1)], dd = after[0] - before[0], dh = after[1] - before[1], l = Math.hypot(dd, dh)
    out.position.push(e.x + dir[0] * d, e.y + h + dy, e.z + dir[1] * d); out.normal.push(dir[0] * dh / l, -dd / l, dir[1] * dh / l); out.colour.push(...GALVANISED); out.finish.push(STEEL.metal, 0); out.uv.push(0, 0)
  }
  for (let k = 0; k < rows - 1; k++) { const u = base + k, v = base + rows + k; if (side > 0) out.index.push(u, u + 1, v, u + 1, v + 1, v); else out.index.push(u, v, u + 1, u + 1, v, v + 1) }
}
/** One 4 m length of low dry-stone wall. */
function wallLength(out, p, q, side, i, last) {
  const inward = e => [-Math.cos(e.heading) * side, -Math.sin(e.heading) * side], a = inward(p), b = inward(q), w = .24, low = -.55, s0 = p.s, s1 = p.s + 4
  const top = k => .50 + .035 * Math.sin(k * 12.7), t0 = top(i), t1 = top(i + 1), at = (e, dir, o, h) => [e.x + dir[0] * o, e.y + h, e.z + dir[1] * o]
  const lay = (quad, normal, uv) => face(out, side > 0 ? quad : [...quad].reverse(), normal, STONE, RUBBLE, side > 0 ? uv : [...uv].reverse())
  lay([at(q, b, w, low), at(p, a, w, low), at(p, a, w, t0), at(q, b, w, t1)], [a[0], .1, a[1]], [[s1, low], [s0, low], [s0, t0], [s1, t1]])
  lay([at(p, a, -w, low), at(q, b, -w, low), at(q, b, -w, t1), at(p, a, -w, t0)], [-a[0], .1, -a[1]], [[s0, low], [s1, low], [s1, t1], [s0, t0]])
  lay([at(q, b, w, t1), at(p, a, w, t0), at(p, a, -w, t0), at(q, b, -w, t1)], [0, 1, 0], [[s1, 2], [s0, 2], [s0, 2.48], [s1, 2.48]])
  const cap = (e, dir, t, f) => face(out, [at(e, dir, w, low), at(e, dir, -w, low), at(e, dir, -w, t), at(e, dir, w, t)], [-Math.sin(e.heading) * f, 0, Math.cos(e.heading) * f], STONE, RUBBLE, [[0, low], [.48, low], [.48, t], [0, t]])
  if (i === 0) cap(p, a, t0, 1)
  if (last) cap(q, b, t1, -1)
}

export function createRoadside({ map, rules, shared, colliders }) {
  const store = chunkStore(), boards = chunkStore(), rails = planRails(map, rules), shapes = []
  for (const { points, side, stone } of rails) for (let i = 0; i < points.length - 1; i++) {
    const p = points[i], q = points[i + 1], out = store.at(p.x, p.z), last = i === points.length - 2, y = Math.min(p.y, q.y)
    if (stone) wallLength(out, p, q, side, i, last); else railLength(out, map, p, q, side, i, last)
    shapes.push(colliders.addBox({
      x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, hx: stone ? .24 : .1, hz: Math.hypot(q.x - p.x, q.z - p.z) / 2 + .04, heading: Math.atan2(q.x - p.x, -(q.z - p.z)),
      minY: y - .7, maxY: Math.max(p.y, q.y) + (stone ? .54 : .76), tag: 'rail',
    }))
  }
  for (const p of planPosts(map, rules, rails)) {
    const out = store.at(p.x, p.z)
    post(out, p.x, p.y - .2, p.y + .98, p.z, p.heading, .11, .10, WHITE, PLAIN)
    post(out, p.x, p.y + .70, p.y + .90, p.z, p.heading, .118, .108, BLACK, PLAIN)
    post(out, p.x, p.y + .74, p.y + .86, p.z, p.heading, .055, .122, p.side > 0 ? AMBER : [.95, .95, .92], REFLECTOR)
  }
  const signs = planSigns(map, rules), texture = drawSigns(signs)
  for (const sign of signs) {
    const { x, y, z, heading, size: { w, h }, lift, uv: [u0, v0, u1, v1] } = sign, c = Math.cos(heading), s = Math.sin(heading)
    const at = (a, up, forward = 0) => [x + c * a + s * forward, y + up, z + s * a - c * forward], out = store.at(x, z), big = sign.posts > 1
    for (const o of big ? [-w * .32, w * .32] : [0]) {
      const [px, , pz] = at(o, 0, .06)
      post(out, px, y - .3, y + lift + h - .06, pz, heading, big ? .11 : .07, big ? .11 : .07, [.36, .37, .38], STEEL)
      if (big) shapes.push(colliders.addCircle({ x: px, z: pz, r: .1, minY: y - .5, maxY: y + lift + h, tag: 'sign' }))
    }
    face(boards.at(x, z), [at(-w / 2, lift), at(w / 2, lift), at(w / 2, lift + h), at(-w / 2, lift + h)], [-s, 0, c], WHITE, PLAIN, [[u0, v1], [u1, v1], [u1, v0], [u0, v0]])
  }

  const metal = shared.patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'roadside', {
    vertexPars: 'attribute vec2 aFinish, aAlong; varying vec2 vFinish, vAlong;', normal: '#include <beginnormal_vertex>\nvFinish = aFinish; vAlong = aAlong;',
    pars: 'varying vec2 vFinish, vAlong;',
    colour: `#include <color_fragment>
      bool rubble = vFinish.x < -.5;
      vec2 stoneSlope = vec2(0.);
      if (rubble) { // Courses of flat stones of uneven length, with dark gaps.
        float course = floor(vAlong.y / .155 + .08 * sin(vAlong.x * 2.1)), run = vAlong.x / (.30 + .22 * hash1(vec2(course, 3.))) + hash1(vec2(course, 7.)) * 9.;
        vec2 inside = vec2(fract(run), fract(vAlong.y / .155 + .08 * sin(vAlong.x * 2.1))) - .5, rim = smoothstep(.36, .5, abs(inside));
        float luck = hash1(vec2(floor(run), course)), rough = texture2D(uDetail, vAlong / 2.3 + luck).g, gap = max(rim.x * .8, rim.y);
        stoneSlope = sign(inside) * rim * .6;
        diffuseColor.rgb *= mix(vec3(.62, .60, .58), vec3(1.25, 1.18, 1.05), luck) * (.55 + .8 * rough) * (1. - .8 * gap);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .088, .026), smoothstep(.52, .78, texture2D(uNoise, vAlong / 7.).g + rough * .12) * .6);
      }
      else diffuseColor.rgb *= .82 + .3 * texture2D(uNoise, vAt.xz * .7 + vAt.y).b;`,
    roughness: 'float roughnessFactor = vFinish.x > .1 ? .46 : .85;',
    metalness: 'float metalnessFactor = max(vFinish.x, 0.);',
    surface: 'if (rubble) { vec3 out3 = toWorld(normal); normal = toView(out3 + stoneSlope.y * vec3(0., 1., 0.) + stoneSlope.x * cross(vec3(0., 1., 0.), out3)); }',
    light: 'reflectedLight.directDiffuse += diffuseColor.rgb * vFinish.y * (.10 + uNight * .9 * exp(-distance(vAt, cameraPosition) / 110.));',
  })
  const print = shared.patch(new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, alphaTest: .5, roughness: .55, metalness: 0 }), 'signs', {
    colour: 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(.30, .31, .32);',
    light: 'if (gl_FrontFacing) reflectedLight.directDiffuse += diffuseColor.rgb * uNight * .30 * exp(-distance(vAt, cameraPosition) / 160.);', // Reflective sheeting.
  })
  const group = new THREE.Group(); group.name = 'roadside'
  for (const [set, material] of [[store, metal], [boards, print]]) for (const chunk of set.all.values()) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(chunk.position, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(chunk.normal, 3)); geometry.setIndex(chunk.index)
    if (material === metal) { geometry.setAttribute('color', new THREE.Float32BufferAttribute(chunk.colour, 3)); geometry.setAttribute('aFinish', new THREE.Float32BufferAttribute(chunk.finish, 2)); geometry.setAttribute('aAlong', new THREE.Float32BufferAttribute(chunk.uv, 2)) } else geometry.setAttribute('uv', new THREE.Float32BufferAttribute(chunk.uv, 2))
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh)
  }
  return {
    group,
    update(eye) { for (const mesh of group.children) { const { center, radius } = mesh.geometry.boundingSphere; mesh.visible = center.distanceTo(eye) < VISIBLE + radius } },
    destroy() { for (const mesh of group.children) mesh.geometry.dispose(); metal.dispose(); print.dispose(); texture.dispose(); for (const shape of shapes) colliders.remove(shape) },
  }
}
