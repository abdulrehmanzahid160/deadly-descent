// The rooms of the government house: the president's office, and the war room deep below it. They lie under the house, out of sight of
// the landscape; the game shows either the world or one room. Local axes: x east, z south, floor at 0.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CAPITAL } from '../core/mapData.js'
import { buildCabin, buildFlat, escortShape, HOMES, HOME_ROOMS, HOME_SPOTS } from './homes.js'

export const ROOMS = {
  office: { y: 170, hx: 8.5, hz: 6, height: 4.8, surface: 'wood', arrive: { x: -6.6, z: 0, heading: Math.PI / 2 }, fromLift: { x: 6.6, z: 0, heading: -Math.PI / 2 } },
  bunker: { y: 110, hx: 12, hz: 9, height: 6.4, surface: 'concrete', arrive: { x: -9.4, z: 6.8, heading: 0 } },
  ...HOME_ROOMS,
}
/** Things to use, in room axes. */
export const SPOTS = {
  office: [{ id: 'exit', x: -7.7, z: 0, r: 1.7, text: 'Go outside' }, { id: 'down', x: 7.7, z: 0, r: 1.7, text: 'Take the lift to the bunker' }, { id: 'desk', x: 0, z: 3.4, r: 2.1, text: 'Run the country' }],
  bunker: [{ id: 'up', x: -9.4, z: 8.2, r: 1.8, text: 'Take the lift up' }, { id: 'command', x: 0, z: 3, r: 2.2, text: 'Take command' }],
  ...HOME_SPOTS,
}
export const SCREEN = { x: 0, y: 3.45, z: -8.72, w: 14.4, h: 5.4 }
export const origin = name => ({ x: CAPITAL.house.x, y: ROOMS[name].y, z: CAPITAL.house.z })

const canvas = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t }
const speckle = (g, w, h, n, colors, size = 2) => { for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length]; g.globalAlpha = .05 + Math.random() * .12; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * size + .5, Math.random() * size + .5) } g.globalAlpha = 1 }

function makeMaterials() {
  const wood = canvas(256, 256, (g, w, h) => { g.fillStyle = '#7a4a28'; g.fillRect(0, 0, w, h); for (let i = 0; i < 150; i++) { g.strokeStyle = i % 2 ? '#5a3319' : '#94602f'; g.globalAlpha = .1 + Math.random() * .16; g.lineWidth = .5 + Math.random() * 2; g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 9, 80, x - 9, 170, x + 4, h); g.stroke() } })
  const parquet = canvas(256, 256, (g, w) => { const s = w / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) { g.fillStyle = `hsl(${26 + Math.random() * 5} ${40 + Math.random() * 8}% ${27 + Math.random() * 8}%)`; if ((i + j) % 2) g.fillRect(i * s, j * s + k * s / 4, s - 1, s / 4 - 1); else g.fillRect(i * s + k * s / 4, j * s, s / 4 - 1, s - 1) } })
  const concrete = canvas(256, 256, (g, w, h) => { g.fillStyle = '#7d8286'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5200, ['#5c6165', '#9ba1a5', '#6c7175'], 4); g.strokeStyle = '#54595d'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); g.fillStyle = '#4c5155'; for (const x of [40, 216]) for (const y of [40, 216]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill() } })
  const floor = canvas(256, 256, (g, w, h) => { g.fillStyle = '#2b3036'; g.fillRect(0, 0, w, h); speckle(g, w, h, 2600, ['#3b4249', '#1c2024'], 3); g.strokeStyle = '#171a1d'; g.lineWidth = 3; g.strokeRect(0, 0, w, h) })
  const books = canvas(512, 256, (g, w, h) => { g.fillStyle = '#2a1a10'; g.fillRect(0, 0, w, h); for (let j = 0; j < 4; j++) { let x = 6; while (x < w - 10) { const b = 7 + Math.random() * 11, t = 40 + Math.random() * 16; g.fillStyle = ['#6d2b26', '#24425a', '#3b5239', '#8a6a35', '#4b3148', '#c0ab84'][Math.floor(Math.random() * 6)]; g.fillRect(x, (j + 1) * 64 - 5 - t, b - 1, t); g.fillStyle = 'rgba(240,210,140,.7)'; g.fillRect(x + 1, (j + 1) * 64 - t + 6, b - 3, 2); x += b } g.fillStyle = '#5a371d'; g.fillRect(0, (j + 1) * 64 - 5, w, 5) } })
  const rug = canvas(512, 512, (g, w) => { const c = w / 2, ring = (r, color) => { g.fillStyle = color; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill() }; ring(256, '#c9a24a'); ring(246, '#1c355f'); ring(206, '#c9a24a'); ring(200, '#e9e2cf'); g.fillStyle = '#c9a24a'; for (let i = 0; i < 16; i++) { g.save(); g.translate(c, c); g.rotate(i * Math.PI / 8); g.beginPath(); g.moveTo(-12, -92); g.lineTo(12, -92); g.lineTo(0, -170); g.fill(); g.restore() } ring(88, '#1c355f'); g.fillStyle = '#f2ede0'; for (const [x, k, h] of [[-34, 42, 62], [34, 38, 54], [0, 48, 88]]) { g.beginPath(); g.moveTo(c + x - k, c + 40); g.lineTo(c + x + k, c + 40); g.lineTo(c + x, c + 40 - h); g.fill() } g.font = 'bold 26px Georgia'; g.fillStyle = '#e9e2cf'; g.textAlign = 'center'; [...'REPUBLIC OF MARLOVIA  ✦  FROM THE SNOW  ✦  '].forEach((ch, i, all) => { g.save(); g.translate(c, c); g.rotate(i / all.length * Math.PI * 2); g.fillText(ch, 0, -216); g.restore() }) })
  const painting = canvas(512, 320, (g, w, h) => { const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#3f5f86'); sky.addColorStop(.6, '#e2b48a'); g.fillStyle = sky; g.fillRect(0, 0, w, h); for (const [base, color, k] of [[190, '#7d8fa6', 60], [225, '#4d6277', 46], [262, '#24394a', 30]]) { g.fillStyle = color; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, base - Math.abs(Math.sin(x * .021 + base) * k) - Math.random() * 12); g.lineTo(w, h); g.fill() } g.fillStyle = '#c4a98a'; g.fillRect(0, 290, w, 30) })
  const racks = canvas(256, 512, (g, w, h) => { g.fillStyle = '#0c0f12'; g.fillRect(0, 0, w, h); for (let j = 0; j < 20; j++) { g.fillStyle = '#1b2025'; g.fillRect(10, j * 25 + 4, w - 20, 20); for (let i = 0; i < 15; i++) if (Math.random() < .6) { g.fillStyle = ['#46f09a', '#46f09a', '#52b8ff', '#ffb347', '#ff5a47'][Math.floor(Math.random() * 5)]; g.fillRect(20 + i * 14, j * 25 + 12, 5, 4) } } })
  const consoles = canvas(512, 256, (g, w, h) => {
    g.fillStyle = '#04080c'; g.fillRect(0, 0, w, h)
    for (let k = 0; k < 2; k++) { const x0 = k * 256 + 10; g.strokeStyle = '#1c6d8a'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(x0, 20 + i * 26); g.lineTo(x0 + 236, 20 + i * 26); g.stroke() } g.strokeStyle = k ? '#ffb347' : '#46f0c8'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x < 236; x += 6) g.lineTo(x0 + x, 120 + Math.sin(x * .05 + k * 2) * 40 + Math.random() * 14); g.stroke(); g.fillStyle = '#8fd8ea'; for (let i = 0; i < 6; i++) g.fillRect(x0 + 6, 190 + i * 9, 40 + Math.random() * 150, 4) }
  })
  const tiles = canvas(128, 128, (g, w, h) => { g.fillStyle = '#9fb0b4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `hsl(195 14% ${82 + Math.random() * 7}%)`; g.fillRect(i * 32 + 1, j * 32 + 1, 30, 30) } })
  const carpet = canvas(256, 256, (g, w, h) => { g.fillStyle = '#23365a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, ['#1a2947', '#304a78'], 2); g.fillStyle = '#c0a060'; for (const [x, y] of [[64, 64], [192, 192]]) for (let k = 0; k < 4; k++) { g.save(); g.translate(x, y); g.rotate(k * Math.PI / 2); g.beginPath(); g.moveTo(0, -16); g.lineTo(4, -4); g.lineTo(-4, -4); g.fill(); g.restore() } })
  const tv = canvas(512, 288, (g, w, h) => { const k = g.createLinearGradient(0, 0, w, h); k.addColorStop(0, '#0c2447'); k.addColorStop(1, '#1f5f8b'); g.fillStyle = k; g.fillRect(0, 0, w, h); g.fillStyle = '#b9d6ea'; for (const [x, y] of [[120, 120], [220, 80], [330, 130]]) { g.beginPath(); g.moveTo(x - 90, 210); g.lineTo(x, y); g.lineTo(x + 90, 210); g.fill() } g.fillStyle = '#c22a24'; g.fillRect(0, 222, w, 66); g.fillStyle = '#fff'; g.font = '800 34px Arial'; g.fillText('WHITECROWN NEWS', 22, 266) })
  const std = (options, repeat) => { const m = new THREE.MeshStandardMaterial(options); m.userData.repeat = repeat; return m }
  const lit = (color, strength = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) })
  return {
    wood: std({ map: wood, roughness: .42 }, 2), parquet: std({ map: parquet, roughness: .32 }, 2.4), wall: std({ color: 0xe9e1cd, roughness: .85 }), cream: std({ color: 0xf6f1e4, roughness: .7 }), marble: std({ color: 0xdfd8cc, roughness: .25 }),
    gold: std({ color: 0xd2a544, metalness: 1, roughness: .28 }), leather: std({ color: 0x5b2c1c, roughness: .45 }), navy: std({ color: 0x1b3158, roughness: .8 }), curtain: std({ color: 0x7a2230, roughness: .9 }), books: std({ map: books, roughness: .8 }, 0),
    rug: std({ map: rug, roughness: .95 }, 0), painting: std({ map: painting, roughness: .6 }, 0), steel: std({ color: 0xaeb6bc, metalness: 1, roughness: .32 }), dark: std({ color: 0x1b1f23, roughness: .55 }), black: std({ color: 0x0c0e10, roughness: .4 }),
    concrete: std({ map: concrete, roughness: .92 }, 3), floor: std({ map: floor, roughness: .28, metalness: .1 }, 2), grey: std({ color: 0x5d666d, roughness: .6, metalness: .3 }), olive: std({ color: 0x4d5a45, roughness: .6, metalness: .3 }), yellow: std({ color: 0xe0ac20, roughness: .6 }), red: std({ color: 0xb3221b, roughness: .4 }),
    oakfloor: std({ map: wood, color: 0xe8d3b4, roughness: .45 }, 2), oak: std({ color: 0xb98d60, roughness: .55 }), linen: std({ color: 0xe3d9c6, roughness: .9 }), mist: std({ color: 0xcfd9dc, roughness: .85 }), sage: std({ color: 0x74846a, roughness: .9 }), terracotta: std({ color: 0xb8623f, roughness: .9 }), leaf: std({ color: 0x3f6a35, roughness: .8 }), tile: std({ map: tiles, roughness: .25 }, 1),
    ivory: std({ color: 0xe6dcc8, roughness: .5 }), carpet: std({ map: carpet, roughness: 1 }, 1.4), flower: std({ color: 0xe9b7c4, roughness: .9 }), tv: new THREE.MeshBasicMaterial({ map: tv }),
    white: std({ color: 0xf4f2ea, roughness: .6 }), fire: lit(0xff7a2a, 2.4), lamp: lit(0xffe2b0, 2.6), tube: lit(0xdfeeff, 3), blue: lit(0x2f8fff, 1.6), led: new THREE.MeshBasicMaterial({ map: racks }), monitor: new THREE.MeshBasicMaterial({ map: consoles }), alarm: lit(0x5a0d08, 1), key: lit(0xff3a22, 1.4), green: lit(0x46f09a, 1.2),
  }
}

/** Collects boxes and other shapes per material and merges them, so a room is a handful of draw calls. */
function builder(materials) {
  const parts = new Map(), solids = []
  const add = (name, geometry, x = 0, y = 0, z = 0, turn = 0, tilt = 0) => {
    const m = materials[name], g = geometry.index ? geometry.toNonIndexed() : geometry
    if (tilt) g.rotateX(tilt)
    if (turn) g.rotateY(-turn)
    g.translate(x, y, z)
    if (m.userData.repeat) { // Textures tile in metres.
      const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, k = 1 / m.userData.repeat
      for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); if (ay > .7) uv.setXY(i, p.getX(i) * k, p.getZ(i) * k); else if (ax > .7) uv.setXY(i, p.getZ(i) * k, p.getY(i) * k); else uv.setXY(i, p.getX(i) * k, p.getY(i) * k) }
    }
    if (!parts.has(name)) parts.set(name, [])
    parts.get(name).push(g)
  }
  const api = {
    add,
    /** x and z: centre, y: underside. */
    box(name, x, y, z, sx, sy, sz, turn = 0, tilt = 0) { add(name, new THREE.BoxGeometry(sx, sy, sz), x, y + sy / 2, z, turn, tilt) },
    cyl(name, x, y, z, r0, r1, h, seg = 16) { add(name, new THREE.CylinderGeometry(r1, r0, h, seg), x, y + h / 2, z) },
    ball(name, x, y, z, r, sy = 1) { const g = new THREE.SphereGeometry(r, 16, 12); g.scale(1, sy, 1); add(name, g, x, y, z) },
    /** Upright picture facing heading. */
    pane(name, x, y, z, w, h, heading = 0) { const g = new THREE.PlaneGeometry(w, h); add(name, g, x, y, z, Math.PI - heading === 0 ? 0 : heading + Math.PI) },
    solid(x0, z0, x1, z1, y0, y1, tag = 'prop', landable = false) { solids.push({ x0, z0, x1, z1, y0, y1, tag, landable }) },
    build(group, flat = []) {
      for (const [name, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), materials[name]); mesh.castShadow = !flat.includes(name) && !(materials[name].isMeshBasicMaterial); mesh.receiveShadow = true; mesh.name = name; group.add(mesh) }
      return solids
    },
  }
  return api
}

function flag(b, x, z, turn) {
  b.cyl('gold', x, 0, z, .22, .16, .1); b.cyl('gold', x, .1, z, .025, .02, 2.7, 8); b.ball('gold', x, 2.86, z, .07)
  // Cloth hanging in folds: three strips.
  ;['navy', 'white', 'gold'].forEach((m, i) => b.box(m, x + Math.cos(turn) * (.1 + i * .13), 1.05 + i * .13, z + Math.sin(turn) * (.1 + i * .13), .14, 1.5 - i * .1, .1 + (i % 2) * .05, turn + (i - 1) * .3))
}

function buildOffice(b) {
  const { hx, hz, height: H } = ROOMS.office
  b.box('parquet', 0, -.2, 0, hx * 2, .2, hz * 2); b.box('cream', 0, H, 0, hx * 2 + .6, .2, hz * 2 + .6)
  // Walls: wood below, plaster above. The south wall has three tall windows.
  const panel = (x, z, len, turn) => { b.box('wall', x, 1.25, z, len, H - 1.25, .3, turn); b.box('wood', x, 0, z, len, 1.25, .34, turn) }
  panel(0, -hz - .15, hx * 2, 0); panel(-hx - .15, 0, hz * 2, Math.PI / 2); panel(hx + .15, 0, hz * 2, Math.PI / 2)
  const windows = [-5, 0, 5], W = 2.3
  let from = -hx
  for (const x of [...windows, hx + W / 2]) { const to = x - W / 2; panel((from + to) / 2, hz + .15, to - from, 0); from = x + W / 2 }
  for (const x of windows) {
    b.box('wood', x, 0, hz + .15, W, .55, .34); b.box('wall', x, 4, hz + .15, W, H - 4, .3)
    for (const s of [-1, 0, 1]) b.box('white', x + s * (W / 2 - .04), .55, hz + .12, .07, 3.45, .12)
    for (const y of [.55, 2.6, 3.94]) b.box('white', x, y, hz + .12, W, .07, .12)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.cyl('curtain', x + s * (W / 2 + .08 + i * .13), .04, hz - .14 - (i % 2) * .07, .1, .085, 4.2, 8)
    b.box('gold', x, 4.24, hz - .2, W + 1.4, .06, .06)
  }
  for (const [x, z, len, turn] of [[0, -hz + .06, hx * 2, 0], [0, hz - .06, hx * 2, 0], [-hx + .06, 0, hz * 2, Math.PI / 2], [hx - .06, 0, hz * 2, Math.PI / 2]]) { b.box('cream', x, H - .3, z, len, .3, .2, turn); b.box('cream', x, 1.22, z, len, .07, .1, turn) }
  b.box('lamp', 0, H - .34, -hz + .2, hx * 2 - .6, .03, .05); b.box('lamp', 0, H - .34, hz - .2, hx * 2 - .6, .03, .05)
  // Desk, chair and flags in front of the middle window.
  b.box('wood', 0, .74, 3.5, 3.1, .07, 1.3); for (const s of [-1, 1]) { b.box('wood', s * 1.1, 0, 3.5, .7, .74, 1.1); for (const y of [.12, .42]) { b.box('gold', s * 1.1, y + .1, 4.07, .16, .03, .03) } } b.box('wood', 0, .1, 2.98, 1.6, .64, .05); b.box('gold', 0, .4, 2.94, .34, .34, .02, 0)
  b.box('leather', 0, .815, 3.5, 1.5, .012, .8)
  b.box('dark', -.85, .81, 3.35, .5, .03, .2); b.box('red', 1.15, .81, 3.3, .22, .08, .26); b.box('red', 1.15, .9, 3.3, .26, .05, .07); b.cyl('gold', -1.25, .81, 3.6, .1, .03, .34, 10); b.add('lamp', new THREE.ConeGeometry(.17, .2, 14, 1, true), -1.25, 1.22, 3.6)
  b.box('white', .1, .828, 3.45, .3, .004, .42, .1); b.box('white', -.3, .828, 3.5, .3, .004, .42, -.14)
  b.solid(-1.6, 2.8, 1.6, 4.2, 0, .82)
  b.box('leather', 0, .44, 4.85, .74, .14, .7); b.box('leather', 0, .55, 5.2, .74, .95, .14, 0, .1); for (const s of [-1, 1]) b.box('leather', s * .4, .62, 4.9, .1, .1, .6); b.cyl('steel', 0, .08, 4.85, .05, .05, .36, 8); b.cyl('steel', 0, .02, 4.85, .34, .3, .06)
  b.solid(-.42, 4.5, .42, 5.35, 0, 1.3); flag(b, -2.5, 5.2, .3); flag(b, 2.5, 5.2, Math.PI - .3); b.solid(-2.8, 5, -2.2, 5.5, 0, 2.9); b.solid(2.2, 5, 2.8, 5.5, 0, 2.9)
  // Round carpet, sofas and a low table.
  { const g = new THREE.CircleGeometry(2.75, 48); b.add('rug', g, 0, .012, -.9, 0, -Math.PI / 2) }
  for (const s of [-1, 1]) {
    b.box('leather', s * 2.15, .12, -.9, .95, .32, 2.5); b.box('leather', s * 2.56, .4, -.9, .2, .52, 2.5); for (const q of [-1, 1]) b.box('leather', s * 2.15, .4, -.9 + q * 1.2, .95, .26, .18); for (const q of [-.75, 0, .75]) b.box('leather', s * 2.08, .44, -.9 + q, .74, .09, .72)
    b.solid(s < 0 ? -2.7 : 1.65, -2.2, s < 0 ? -1.65 : 2.7, .4, 0, .9)
  }
  b.box('wood', 0, .36, -.9, .85, .06, 1.6); for (const s of [-1, 1]) for (const q of [-1, 1]) b.box('gold', s * .36, 0, -.9 + q * .72, .05, .36, .05); b.box('navy', .1, .42, -1.2, .3, .04, .4, .3); b.cyl('white', -.08, .42, -.6, .07, .13, .16); b.solid(-.45, -1.75, .45, -.05, 0, .45)
  // Fireplace with the painting, between bookshelves.
  b.box('marble', 0, 0, -hz + .3, 2.5, 1.3, .6); b.box('marble', 0, 1.3, -hz + .32, 2.8, .1, .72); b.box('black', 0, .08, -hz + .57, 1.4, .92, .1); b.box('fire', 0, .12, -hz + .63, .9, .22, .04); b.box('wood', 0, .1, -hz + .66, 1, .12, .12, .2)
  b.box('gold', 0, 1.85, -hz + .05, 2.5, 1.66, .08); b.pane('painting', 0, 2.68, -hz + .1, 2.3, 1.46, Math.PI); b.solid(-1.4, -hz, 1.4, -hz + .7, 0, 1.4)
  for (const s of [-1, 1]) { b.box('wood', s * 5.1, 0, -hz + .22, 4.4, 3.4, .44); b.pane('books', s * 5.1, 1.72, -hz + .45, 4.1, 3, Math.PI); b.box('wood', s * 5.1, 3.4, -hz + .26, 4.6, .14, .56); b.solid(s * 5.1 - 2.2, -hz, s * 5.1 + 2.2, -hz + .5, 0, 3.4) }
  // The door out (west) and the lift down (east).
  b.box('wood', -hx + .04, 0, 0, .1, 3, 2.3); for (const s of [-1, 1]) { b.box('wood', -hx + .1, .1, s * .55, .05, 2.75, 1.02); b.box('gold', -hx + .16, 1.05, s * .12, .06, .2, .04) } b.box('gold', -hx + .06, 3, 0, .14, .08, 2.5)
  b.box('grey', hx - .02, 0, 0, .12, 2.7, 2.2); for (const s of [-1, 1]) b.box('steel', hx - .08, .04, s * .47, .05, 2.5, .92); b.box('black', hx - .1, 2.72, 0, .06, .24, .9); b.box('key', hx - .14, 2.79, 0, .02, .09, .34); b.box('steel', hx - .06, 1.05, 1.4, .06, .3, .16); b.box('green', hx - .1, 1.2, 1.4, .02, .05, .05)
  // Chandelier, and two chairs by the desk for visitors.
  b.cyl('gold', 0, H - .9, -.9, .02, .02, .9, 6); b.add('gold', new THREE.TorusGeometry(.62, .025, 6, 28), 0, H - .9, -.9, 0, Math.PI / 2); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.cyl('white', Math.cos(a) * .62, H - .88, -.9 + Math.sin(a) * .62, .02, .02, .12, 6); b.ball('lamp', Math.cos(a) * .62, H - .72, -.9 + Math.sin(a) * .62, .035, 1.5) }
  for (const s of [-1, 1]) { b.box('navy', s * 1.2, .42, 2, .56, .1, .54); b.box('navy', s * 1.2, .5, 1.76, .56, .55, .08); for (const q of [-1, 1]) for (const p of [-1, 1]) b.box('wood', s * 1.2 + q * .24, 0, 2 + p * .22, .05, .42, .05); b.solid(s * 1.2 - .3, 1.7, s * 1.2 + .3, 2.3, 0, 1) }
}

export const SEATS = [[-5.2, -3.1], [-1.75, -3.1], [1.75, -3.1], [5.2, -3.1], [-4.6, .1], [4.6, .1]]
function buildBunker(b) {
  const { hx, hz, height: H } = ROOMS.bunker
  b.box('floor', 0, -.2, 0, hx * 2, .2, hz * 2); b.box('concrete', 0, H, 0, hx * 2 + .8, .3, hz * 2 + .8)
  for (const s of [-1, 1]) { b.box('concrete', 0, 0, s * (hz + .2), hx * 2 + .8, H, .4); b.box('concrete', s * (hx + .2), 0, 0, .4, H, hz * 2) }
  // Concrete ribs, ducts, pipes and light strips.
  for (let i = 0; i < 6; i++) { const z = -hz + 1.2 + i * 3.1; b.box('concrete', 0, H - .5, z, hx * 2, .5, .5); for (const s of [-1, 1]) if (z > -7) { b.box('concrete', s * (hx - .3), 0, z, .6, H - .5, .5) } if (i < 5) for (const x of [-7.4, -2.5, 2.5, 7.4]) { b.box('dark', x, H - .16, z + 1.55, 2.6, .12, .36); b.box('tube', x, H - .18, z + 1.55, 2.4, .03, .16) } }
  for (const s of [-1, 1]) { b.add('steel', new THREE.CylinderGeometry(.34, .34, hz * 2, 14), s * 9.7, H - .95, 0, 0, Math.PI / 2); for (const q of [0, .24]) b.add('red', new THREE.CylinderGeometry(.06, .06, hz * 2, 8), s * (8.9 + q), H - .72, 0, 0, Math.PI / 2); b.box('blue', s * (hx - .02), .06, 0, .03, .05, hz * 2 - 1) }
  // Main screen in its frame, and two smaller ones at an angle.
  b.box('dark', SCREEN.x, SCREEN.y - SCREEN.h / 2 - .16, SCREEN.z - .16, SCREEN.w + .4, SCREEN.h + .32, .2); b.box('grey', 0, 0, SCREEN.z - .1, hx * 2 - 5, .56, .5); b.box('blue', 0, .57, SCREEN.z + .16, hx * 2 - 5.4, .03, .03)
  for (const s of [-1, 1]) b.box('dark', s * 9.75, 2.05, -7.35, 4.2, 2.5, .14, s * .72)
  // Two rows of consoles facing the screen.
  const desk = (x, z, w) => {
    b.box('grey', x, 0, z, w, .7, .5); b.box('dark', x, .7, z + .18, w + .1, .05, .95); b.solid(x - w / 2 - .05, z - .3, x + w / 2 + .05, z + .66, 0, 1.1)
    for (let q = -w / 2 + .72; q < w / 2 - .4; q += 1.42) { b.box('black', x + q, .82, z + .02, 1.3, .52, .06, 0, -.12); b.pane('monitor', x + q, 1.09, z + .075, 1.22, .46, Math.PI); b.box('black', x + q, .752, z + .42, .5, .02, .18); b.box(['key', 'green', 'blue'][Math.abs(Math.round(q)) % 3], x + q + .4, .756, z + .4, .05, .02, .05) }
  }
  desk(-3.6, -4.1, 7); desk(3.6, -4.1, 7); desk(-4.7, -.9, 4.4); desk(4.7, -.9, 4.4)
  for (const [x, z] of SEATS) { b.box('dark', x, .4, z + .06, .5, .09, .5); b.box('dark', x, .5, z + .46, .48, .74, .07, 0, .3); b.cyl('steel', x, .06, z + .06, .035, .035, .34, 8); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; b.box('steel', x + Math.cos(a) * .15, .04, z + .06 + Math.sin(a) * .15, .3, .03, .04, a) } b.solid(x - .26, z - .2, x + .26, z + .4, 0, 1.1) }
  // The commander's platform with the command desk.
  b.box('grey', 0, 0, 4, 7, .32, 4.2); b.box('floor', 0, .32, 4, 7, .02, 4.2); for (let i = 0; i < 22; i++) b.box(i % 2 ? 'yellow' : 'black', -3.42 + i * .326, .3, 1.88, .326, .05, .06); b.box('blue', 0, .12, 1.88, 6.9, .04, .03)
  b.solid(-3.5, 1.9, 3.5, 6.1, -.3, .34, 'floor', true)
  b.box('dark', 0, .34, 2.7, 3.6, .62, .7); b.box('steel', 0, .96, 2.72, 3.8, .06, 1); b.box('dark', 0, 1.02, 2.4, 3.6, .1, .24, 0, .3); b.solid(-1.9, 2.25, 1.9, 3.2, .3, 1.3)
  for (const s of [-1, 1]) { b.box('black', s * .95, 1.05, 2.45, .72, .42, .05, 0, -.2); b.pane('monitor', s * .95, 1.27, 2.5, .66, .36, Math.PI); b.box('yellow', s * 1.52, 1.02, 2.85, .22, .02, .22); b.cyl('steel', s * 1.52, 1.03, 2.85, .06, .05, .04); b.box('key', s * 1.52, 1.06, 2.85, .02, .05, .1) }
  b.box('red', -.42, 1.02, 2.92, .2, .07, .24); b.box('red', -.42, 1.1, 2.92, .24, .05, .06); b.box('black', .28, 1.02, 2.88, .34, .03, .3); for (let i = 0; i < 9; i++) b.box(i === 8 ? 'key' : 'white', .19 + i % 3 * .09, 1.05, 2.8 + Math.floor(i / 3) * .08, .06, .015, .05)
  for (const s of [-1, 1]) { b.box('steel', s * 3.42, .34, 4, .05, .95, .05); b.box('steel', s * 3.42, .34, 5.9, .05, .95, .05); b.box('steel', s * 3.42, 1.26, 4.95, .05, .05, 1.95); b.box('steel', s * 3.42, .8, 4.95, .03, .03, 1.95) }
  // Server racks on the west wall, lockers and a map table in the east.
  for (let i = 0; i < 5; i++) { b.box('black', -hx + .62, 0, -5 + i * 1.62, 1, 2.6, 1.42); b.pane('led', -hx + 1.13, 1.3, -5 + i * 1.62, 1.3, 2.4, Math.PI / 2) } b.solid(-hx, -5.8, -hx + 1.15, 2.3, 0, 2.6)
  b.box('olive', hx - .55, 0, 5.2, .8, 2.1, 3.6); for (let i = 0; i < 4; i++) b.box('dark', hx - .96, .1, 3.8 + i * .9, .02, 1.9, .03); b.solid(hx - 1, 3.3, hx, 7.1, 0, 2.1)
  b.box('dark', 8.6, 0, 3.6, 1, .8, 2); b.box('steel', 8.6, .8, 3.6, 1.6, .06, 2.7); b.box('blue', 8.6, .862, 3.6, 1.3, .012, 2.3); for (const [x, z, h] of [[8.2, 3, .2], [8.9, 3.4, .3], [8.5, 4.1, .24], [8.8, 4.5, .12]]) b.add('white', new THREE.ConeGeometry(.24, h, 5), x, .87 + h / 2, z); b.solid(7.8, 2.2, 9.4, 5, 0, .9)
  // Lift, and the open blast door beside it.
  b.box('grey', -9.4, 0, hz - .02, 2.4, 2.9, .16); for (const s of [-1, 1]) b.box('steel', -9.4 + s * .5, .04, hz - .1, .98, 2.6, .05); b.box('black', -9.4, 2.94, hz - .1, .9, .24, .06); b.box('key', -9.4, 3.01, hz - .14, .34, .09, .02); for (let i = 0; i < 12; i++) b.box(i % 2 ? 'yellow' : 'black', -10.6 + (i + .5) * .2, .003, hz - 1.1, .2, .006, .24)
  b.add('steel', new THREE.CylinderGeometry(1.75, 1.75, .5, 40), 5.4, 1.95, hz - .3, 0, Math.PI / 2); b.add('grey', new THREE.TorusGeometry(1.75, .2, 10, 40), 5.4, 1.95, hz - .1); b.add('dark', new THREE.TorusGeometry(.5, .05, 8, 24), 5.4, 1.95, hz - .62); for (let i = 0; i < 3; i++) b.box('dark', 5.4, 1.92, hz - .62, 1, .06, .05, 0, 0); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; b.add('dark', new THREE.CylinderGeometry(.1, .1, .3, 10), 5.4 + Math.cos(a) * 1.4, 1.95 + Math.sin(a) * 1.4, hz - .5, 0, Math.PI / 2) } b.solid(3.4, hz - .7, 7.4, hz, 0, 4)
  // Warning lamps.
  for (const [x, z] of BEACONS) { b.cyl('dark', x, 4.7, z, .16, .16, .08, 12); b.box('grey', x + Math.sign(x) * .2, 4.66, z, .4, .06, .12) }
}
export const BEACONS = [[-11, -4], [11, -4], [-11, 5.4], [11, 5.4]]

/** view: a texture of what lies outside the office windows. screens: { main, left, right } materials. */
export function createRooms({ scene, colliders, screens, view }) {
  const materials = makeMaterials(), groups = {}, solids = {}, live = []
  const lights = Array.from({ length: 5 }, () => { const light = new THREE.PointLight(0xffffff, 0, 26, 1.7); light.visible = false; scene.add(light); return light })
  for (const [name, build] of [['office', buildOffice], ['bunker', buildBunker], ...HOMES.map((id, i) => [id, b => buildFlat(b, i)]), ['cabin', buildCabin]]) {
    const group = new THREE.Group(), b = builder(materials), o = origin(name), { hx, hz, height } = ROOMS[name]
    group.name = `room ${name}`; group.position.set(o.x, o.y, o.z); group.visible = false; scene.add(group); groups[name] = group
    build(b)
    for (const [x0, z0, x1, z1] of [[-hx - 1, -hz - 1, hx + 1, -hz], [-hx - 1, hz, hx + 1, hz + 1], [-hx - 1, -hz, -hx, hz], [hx, -hz, hx + 1, hz]]) b.solid(x0, z0, x1, z1, -.5, height, 'building')
    solids[name] = b.build(group, ['cream', 'wall', 'concrete', 'parquet', 'floor', 'linen', 'mist', 'oakfloor', 'carpet', 'tile', 'ivory'])
  }
  // The street behind the windows of the homes.
  const street = new THREE.MeshBasicMaterial({ map: view }); for (const id of HOMES) { const pane_ = new THREE.Mesh(new THREE.PlaneGeometry(22, 9.3), street); pane_.position.set(0, 1.9, -9); groups[id].add(pane_) }
  // Sky and two fighters outside the cabin of State One.
  const heaven = canvas(1024, 512, (g, w, h) => {
    const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#2c6cb8'); k.addColorStop(.55, '#a8cdea'); k.addColorStop(.62, '#e9f2f8'); k.addColorStop(1, '#c9d8e4'); g.fillStyle = k; g.fillRect(0, 0, w, h)
    for (let i = 0; i < 170; i++) { const x = Math.random() * w, y = h * (.6 + Math.random() * .38), r = 14 + Math.random() * 46; for (const o of [-w, 0, w]) { const c = g.createRadialGradient(x + o, y, 0, x + o, y, r); c.addColorStop(0, 'rgba(255,255,255,.5)'); c.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = c; g.fillRect(x + o - r, y - r, r * 2, r * 2) } }
  })
  heaven.repeat.set(2, 1); const sky = new THREE.MeshBasicMaterial({ map: heaven }), ground = new THREE.MeshBasicMaterial({ color: 0x9fb2c0 }), escorts = []
  const skies = [-1, 1].map(s => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 34), sky); mesh.position.set(s * 26, -4.5, 0); mesh.rotation.y = -s * Math.PI / 2; groups.cabin.add(mesh); return mesh })
  { const shape = mergeGeometries(escortShape().map(g => { for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name); return g })), m = new THREE.MeshBasicMaterial({ color: 0x5c6a78 }); m.onBeforeCompile = shader => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y;'); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .72 + .5 * vUp;') }; for (const s of [-1, 1]) { const jet = new THREE.Mesh(shape, m); jet.visible = false; groups.cabin.add(jet); escorts.push({ jet, s }) } }
  const flight = { on: false, night: 0 }
  // The view behind the office windows, wider than the wall so that it shifts a little as one walks.
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(30, 12.7), new THREE.MeshBasicMaterial({ map: view })); outside.position.set(0, 2.4, 9.6); outside.rotation.y = Math.PI; groups.office.add(outside)
  const pane = (material, x, y, z, w, h, turn = 0) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); mesh.position.set(x, y, z); mesh.rotation.y = -turn; groups.bunker.add(mesh); return mesh }
  pane(screens.main, SCREEN.x, SCREEN.y, SCREEN.z, SCREEN.w, SCREEN.h)
  for (const [s, material] of [[-1, screens.left], [1, screens.right]]) pane(material, s * 9.7, 3.3, -7.26, 4, 2.25, s * .72)
  // Turning warning lamps: a glowing cap and a bright sweeping blade of light.
  const caps = new THREE.MeshBasicMaterial({ color: 0x4a0a06 }), blade = new THREE.MeshBasicMaterial({ color: 0xff2a18, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  const beacons = BEACONS.map(([x, z]) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 8, 0, 7, 0, Math.PI / 2), caps); cap.position.set(x, 4.78, z)
    const shape = new THREE.ConeGeometry(.75, 4.6, 20, 1, true); shape.translate(0, -2.3, 0); shape.rotateX(Math.PI / 2); const beam = new THREE.Mesh(shape, blade); beam.position.set(x, 4.86, z); groups.bunker.add(cap, beam); return beam
  })
  let shown = null, time = 0
  function place(name) {
    const o = origin(name), set = (i, x, y, z, color, power, distance = 26) => { const l = lights[i]; l.position.set(o.x + x, o.y + y, o.z + z); l.color.set(color); l.intensity = l.userData.power = power; l.distance = distance }
    if (name === 'office') { set(0, 0, 3.7, -.9, 0xffd9a0, 42); set(1, -5, 2.8, 4.6, 0xdce9ff, 26); set(2, 5, 2.8, 4.6, 0xdce9ff, 26); set(3, 0, .7, -4.7, 0xff8a3c, 5, 9); set(4, -1.2, 1.5, 3.4, 0xffd9a0, 3, 6) }
    else if (name === 'cabin') { set(0, 0, 2.1, -13, 0xffe2b8, 7, 9); set(1, 0, 2.1, -7.4, 0xffe2b8, 9, 9); set(2, 0, 2.1, -1.6, 0xffe2b8, 9, 9); set(3, 0, 2.1, 3.6, 0xffe2b8, 9, 9); set(4, 0, 2.1, 10, 0xffe2b8, 9, 10) }
    else if (HOMES.includes(name)) { set(0, -3.4, 2.5, -1.6, 0xffdfb0, 13, 12); set(1, -1, 1.7, 2, 0xffd9a0, 8, 8); set(2, 4.4, 2.5, -2.4, 0xffdfb0, 9, 9); set(3, 4.4, 2.5, 3, 0xf2f6ff, 9, 8); set(4, -3.4, 1.8, -4.3, 0xdce9ff, 6, 8) }
    else { set(0, -5.5, 5.3, 3, 0xdbe8ff, 78); set(1, 5.5, 5.3, 3, 0xdbe8ff, 78); set(2, 0, 4.4, -4.6, 0x7ab8ff, 46); set(3, -9, 4.4, 1, 0xff2010, 0); set(4, 9, 4.4, 1, 0xff2010, 0) }
  }
  return {
    materials, flight, objects: [...Object.values(groups), ...lights],
    get shown() { return shown },
    /** Takes the room out of the picture for a moment, without leaving it. */
    dim(on) { for (const [id, group] of Object.entries(groups)) group.visible = !on && id === shown; for (const light of lights) light.visible = !on && !!shown },
    show(name) {
      for (const shape of live.splice(0)) colliders.remove(shape)
      for (const [id, group] of Object.entries(groups)) group.visible = id === name
      for (const light of lights) light.visible = !!name
      shown = name
      if (!name) return
      place(name); const o = origin(name)
      for (const s of solids[name]) live.push(colliders.addBox({ x: o.x + (s.x0 + s.x1) / 2, z: o.z + (s.z0 + s.z1) / 2, hx: (s.x1 - s.x0) / 2, hz: (s.z1 - s.z0) / 2, heading: 0, minY: o.y + s.y0, maxY: o.y + s.y1, tag: s.tag, landable: s.landable }))
    },
    /** alarm 0..1: how far the war room has gone over to red light. */
    update(dt, alarm = 0) {
      time += dt
      if (shown === 'cabin') {
        heaven.offset.x += dt * (flight.on ? .012 : 0); const day = 1 - flight.night * .88; sky.color.setRGB(day, day, day + flight.night * .06); for (const mesh of skies) mesh.material = flight.on ? sky : ground; ground.color.setRGB(.5 * day, .58 * day, .65 * day)
        escorts.forEach(({ jet, s }, i) => { jet.visible = flight.on && flight.escort; jet.position.set(s * (13 + Math.sin(time * .3 + i) * .8), -1.5 + Math.sin(time * .5 + i * 2) * .4, -5 + i * 4 + Math.sin(time * .21 + i) * 1.6); jet.rotation.z = Math.sin(time * .4 + i) * .06 }); return
      }
      if (shown === 'office') { lights[3].intensity = 5 * (.8 + .25 * Math.sin(time * 11) * Math.sin(time * 7.3)); return }
      if (shown !== 'bunker') return
      const pulse = .5 + .5 * Math.sin(time * 5)
      for (const i of [0, 1]) lights[i].intensity = lights[i].userData.power * (1 - .78 * alarm)
      for (const i of [3, 4]) lights[i].intensity = alarm * (22 + 40 * (i === 3 ? pulse : 1 - pulse))
      materials.tube.color.setRGB(.87 * 3, .93 * 3, 3).multiplyScalar(1 - .85 * alarm)
      caps.color.setRGB(.3 + 3.4 * alarm, .04 + .2 * alarm, .03 + .1 * alarm); blade.opacity = .16 * alarm
      beacons.forEach((beam, i) => { beam.visible = alarm > .02; beam.rotation.y = time * 3.6 + i * 1.7 })
      if (materials.led.map && Math.floor(time * 3) !== Math.floor((time - dt) * 3)) materials.led.map.offset.y = Math.floor(Math.random() * 20) * 25 / 512
    },
    destroy() {
      this.show(null)
      for (const group of Object.values(groups)) { scene.remove(group); group.traverse(node => node.geometry?.dispose()) }
      for (const light of lights) { scene.remove(light); light.dispose() }
      heaven.dispose(); for (const m of [sky, ground, street, escorts[0].jet.material]) m.dispose()
      for (const m of [...Object.values(materials), caps, blade, outside.material]) { if (m.map && m.map !== view) m.map.dispose(); m.dispose() }
    },
  }
}
