// Rooms to visit: furnished homes behind the front doors of the towns, and the cabin of State One. Same builder and local axes as the
// other rooms (x east, z south, floor at 0); rooms.js puts them together.
import * as THREE from 'three'

const EAST = Math.PI / 2
/** Homes: the front door is in the west wall. Three ways to furnish the same plan. */
export const HOMES = ['flat0', 'flat1', 'flat2']
const FLAT = { y: 140, hx: 7, hz: 5, height: 3, surface: 'wood', title: 'Somebody\'s home', arrive: { x: -5.9, z: 1.6, heading: EAST } }
export const CABIN = { y: 140, hx: 2.7, hz: 16, height: 2.5, surface: 'wood', title: 'State One', arrive: { x: -1.5, z: 6.6, heading: EAST } }
export const HOME_ROOMS = { flat0: { ...FLAT }, flat1: { ...FLAT }, flat2: { ...FLAT }, cabin: CABIN }
export const HOME_SPOTS = {
  ...Object.fromEntries(HOMES.map(id => [id, [{ id: 'exit', x: -6.4, z: 1.6, r: 1.5, text: 'Go outside' }]])),
  cabin: [{ id: 'exit', x: -2.2, z: 6.6, r: 1.1, text: 'Leave the aircraft' }, { id: 'captain', x: -.9, z: -5.6, r: 1.7, text: 'Tell the captain where to go' }, { id: 'cockpit', x: 0, z: -15.3, r: 1.2, text: 'Take the controls yourself' }],
}
const SCHEMES = [
  { wall: 'wall', sofa: 'sage', bed: 'navy', wood: 'oak', floor: 'parquet', soft: 'terracotta', kitchen: 'white' },
  { wall: 'linen', sofa: 'terracotta', bed: 'sage', wood: 'wood', floor: 'oakfloor', soft: 'navy', kitchen: 'sage' },
  { wall: 'mist', sofa: 'navy', bed: 'curtain', wood: 'oak', floor: 'oakfloor', soft: 'gold', kitchen: 'dark' },
]

/** Sofa along x or z; its back is on the side of `heading` turned round. */
export function couch(b, m, x, z, len, heading, { cushion = null } = {}) {
  const c = Math.cos(heading), s = Math.sin(heading), at = (r, f) => [x + c * r + s * f, z + s * r - c * f] // r to the right, f to the front.
  const part = (r, f, y, w, h, d) => { const [px, pz] = at(r, f); b.box(m, px, y, pz, w, h, d, heading) }
  part(0, 0, .1, len, .32, .92); part(0, -.38, .4, len, .46, .2); for (const k of [-1, 1]) part(k * (len / 2 - .09), .02, .4, .18, .24, .88)
  const n = Math.max(1, Math.round(len / .8)), w = (len - .4) / n; for (let i = 0; i < n; i++) part(-len / 2 + .2 + w * (i + .5), .06, .42, w - .03, .1, .74)
  if (cushion) for (const k of [-1, 1]) { const [px, pz] = at(k * (len / 2 - .42), -.16); b.box(cushion, px, .52, pz, .4, .36, .13, heading, 0) }
  const ex = Math.abs(c) * len / 2 + Math.abs(s) * .46, ez = Math.abs(s) * len / 2 + Math.abs(c) * .46; b.solid(x - ex, z - ez, x + ex, z + ez, 0, .86)
}
/** Bed with its head at z0 (heading 0: the head is in the north). */
export function doubleBed(b, x, z, m, frame, { w = 1.8, l = 2.1 } = {}) {
  b.box(frame, x, .08, z + l / 2, w + .14, .26, l + .06); b.box(frame, x, .1, z - .05, w + .3, 1.05, .1); b.box('white', x, .34, z + l / 2, w, .2, l - .04); b.box(m, x, .4, z + l * .66, w + .06, .17, l * .7)
  for (const s of [-1, 1]) { b.box('white', x + s * w * .25, .54, z + .3, w * .4, .15, .42, 0, .12); b.box(frame, x + s * (w / 2 + .42), 0, z + .22, .46, .48, .42); b.cyl('gold', x + s * (w / 2 + .42), .48, z + .22, .06, .02, .24, 10); b.cyl('lamp', x + s * (w / 2 + .42), .72, z + .22, .13, .09, .17, 14) }
  b.solid(x - w / 2 - .66, z - .12, x + w / 2 + .66, z + .46, 0, .9); b.solid(x - w / 2 - .08, z, x + w / 2 + .08, z + l + .02, 0, .62)
}
const plant = (b, x, z, h = 1.4) => { b.cyl('white', x, 0, z, .17, .22, h * .3, 12); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .1 + i % 3 * .1; b.ball('leaf', x + Math.cos(a) * r, h * (.42 + i * .06), z + Math.sin(a) * r, h * .13, 1.25) } b.solid(x - .2, z - .2, x + .2, z + .2, 0, h) }
const diningChair = (b, x, z, turn, m = 'wood') => { const s = Math.sin(turn), c = Math.cos(turn); b.box(m, x, .43, z, .44, .05, .44, turn); b.box(m, x - s * .2, .48, z + c * .2, .44, .46, .04, turn); for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(m, x + p * .18, 0, z + q * .18, .04, .43, .04) }
const frameOf = (b, x, y, z, w, h, heading, picture = 'painting') => { const s = Math.sin(heading), c = -Math.cos(heading), side = Math.abs(s) > .5; b.box('dark', x, y - h / 2 - .04, z, side ? .04 : w + .08, h + .08, side ? w + .08 : .04); b.pane(picture, x + s * .026, y, z + c * .026, w, h, heading) }

export function buildFlat(b, index) {
  const { hx, hz, height: H } = FLAT, k = SCHEMES[index], wall = k.wall
  b.box(k.floor, 0, -.2, 0, hx * 2, .2, hz * 2); b.box('cream', 0, H, 0, hx * 2 + .6, .2, hz * 2 + .6)
  // Outer walls. North: a wide window to the street in the living room and one in the bedroom.
  const holes = [[-5.4, -1.6], [3.2, 5.4]], sill = .75, head = 2.55
  let from = -hx; for (const [a, c] of [...holes, [hx, hx]]) { if (a > from) b.box(wall, (from + a) / 2, 0, -hz - .12, a - from, H, .24); from = c }
  for (const [a, c] of holes) {
    const m = (a + c) / 2, w = c - a; b.box(wall, m, 0, -hz - .12, w, sill, .24); b.box(wall, m, head, -hz - .12, w, H - head, .24); b.box('white', m, sill - .02, -hz + .02, w + .2, .05, .3)
    const n = Math.round(w / 1.2); for (let i = 0; i <= n; i++) b.box('white', a + w * i / n, sill, -hz - .1, .06, head - sill, .09); for (const y of [sill, head - .06]) b.box('white', m, y, -hz - .1, w, .06, .09)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.cyl(k.soft, m + s * (w / 2 + .3 - i * .13), .05, -hz + .13 + (i % 2) * .06, .085, .07, 2.7, 8); b.cyl('gold', m, 2.74, -hz + .16, .001, .001, .001, 3); b.box('gold', m, 2.76, -hz + .16, w + 1, .035, .035)
  }
  b.box(wall, 0, 0, hz + .12, hx * 2, H, .24); for (const s of [-1, 1]) b.box(wall, s * (hx + .12), 0, 0, .24, H, hz * 2)
  // Inner walls: the bedroom (north-east) and the bathroom (south-east), each with an open doorway.
  const wallX = (x0, x1, z) => { b.box(wall, (x0 + x1) / 2, 0, z, x1 - x0, H, .14); b.solid(x0, z - .07, x1, z + .07, 0, H, 'building') }, wallZ = (x, z0, z1) => { b.box(wall, x, 0, (z0 + z1) / 2, .14, H, z1 - z0); b.solid(x - .07, z0, x + .07, z1, 0, H, 'building') }
  const doorway = (x, z0, z1) => { b.box(wall, x, 2.15, (z0 + z1) / 2, .14, H - 2.15, z1 - z0); for (const z of [z0, z1]) b.box('white', x, 0, z, .2, 2.15, .09); b.box('white', x, 2.12, (z0 + z1) / 2, .2, .09, z1 - z0 + .09) }
  wallZ(1.8, -hz, -.6); doorway(1.8, -.6, .5); wallZ(1.8, .5, 1.6); doorway(1.8, 1.6, 2.6); wallZ(1.8, 2.6, hz); wallX(1.8, hx, 1.05)
  for (const [x, z, sx, sz] of [[-hx / 2 + .9, -hz + .02, hx + 1.8, .03], [0, hz - .02, hx * 2, .03], [-hx + .02, -1.7, .03, 5.4], [hx - .02, 0, .03, hz * 2]]) b.box('white', x, 0, z, sx, .11, sz)
  // Front door with a mat, coats and a mirror.
  b.box('white', -hx + .03, 0, 1.6, .1, 2.25, 1.2); b.box(k.wood, -hx + .08, .02, 1.6, .06, 2.12, 1); b.ball('gold', -hx + .15, 1.02, 1.98, .04); b.box('dark', -hx + .75, .002, 1.6, .7, .016, 1); b.box(k.wood, -hx + .06, 1.65, 3, .04, .1, 1); for (let i = 0; i < 4; i++) b.box(['navy', 'curtain', 'dark', 'sage'][(i + index) % 4], -hx + .16, .86, 2.66 + i * .23, .13, .78, .19)
  // Living room.
  couch(b, k.sofa, -3.4, -.1, 2.9, 0, { cushion: k.soft }); b.box(k.soft, -3.4, .003, -1.9, 3.6, .014, 2.5); b.box('cream', -3.4, .006, -1.9, 3.3, .014, 2.2)
  b.box(k.wood, -3.4, .34, -1.8, 1.25, .05, .65); for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box('dark', -3.4 + p * .55, 0, -1.8 + q * .26, .04, .34, .04); b.box('navy', -3.6, .39, -1.8, .28, .05, .2, .3); b.cyl('white', -3.1, .39, -1.7, .05, .06, .1, 12); b.solid(-4.05, -2.15, -2.75, -1.45, 0, .42)
  b.box(k.wood, -3.4, .1, -hz + .3, 2.4, .42, .42); b.box('black', -3.4, .6, -hz + .28, 1.5, .86, .05); b.pane('tv', -3.4, 1.03, -hz + .312, 1.44, .8, Math.PI); b.solid(-4.6, -hz, -2.2, -hz + .52, 0, .6)
  b.box(k.wood, -hx + .2, 0, -2.6, .36, 2.1, 1.8); b.pane('books', -hx + .39, 1.06, -2.6, 1.7, 1.96, EAST); b.solid(-hx, -3.5, -hx + .4, -1.7, 0, 2.1); plant(b, -hx + .5, -4.4, 1.5); plant(b, 1.3, -4.4, 1.3)
  b.cyl('dark', -1.4, 0, .1, .15, .15, .03); b.cyl('dark', -1.4, .03, .1, .012, .012, 1.45, 6); b.cyl('lamp', -1.4, 1.4, .1, .2, .13, .26, 16)
  frameOf(b, 1.72, 1.65, -2.6, 1.5, .95, -EAST); frameOf(b, -hx + .03, 1.7, -.4, .8, 1, EAST)
  // Dining table for four, and the kitchen along the south wall.
  b.box(k.wood, -.9, .72, 1.9, 1.5, .05, .85); for (const [p, q] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(k.wood, -.9 + p * .66, 0, 1.9 + q * .34, .06, .72, .06); for (const s of [-1, 1]) for (const p of [-.36, .36]) diningChair(b, -.9 + p, 1.9 + s * .66, s > 0 ? 0 : Math.PI, k.wood)
  b.solid(-1.7, 1.45, -.1, 2.35, 0, .8); b.cyl('steel', -.9, .77, 1.9, .16, .22, .07, 18); for (let i = 0; i < 5; i++) b.ball(i % 2 ? 'terracotta' : 'leaf', -.9 + Math.cos(i * 1.3) * .1, .86, 1.9 + Math.sin(i * 1.3) * .1, .055); b.cyl('dark', -.9, 1.95, 1.9, .008, .008, 1.05, 5); b.cyl('lamp', -.9, 1.8, 1.9, .23, .06, .17, 18)
  b.box(k.kitchen, -2.4, .1, hz - .32, 6.2, .8, .6); b.box('dark', -2.4, 0, hz - .3, 6.2, .1, .5); b.box('marble', -2.4, .9, hz - .33, 6.26, .04, .66); b.box('white', -2.4, .94, hz - .01, 6.2, .55, .03); b.box(k.kitchen, -2.9, 1.5, hz - .18, 5.2, .75, .36); b.box('lamp', -2.9, 1.485, hz - .3, 5, .015, .04)
  for (let i = 0; i < 10; i++) { b.box('dark', -5.5 + i * .62 + .3, .12, hz - .622, .006, .76, .006); b.box('steel', -5.2 + i * .62, .78, hz - .635, .22, .014, .02) } b.box('black', -3.6, .941, hz - .34, .62, .006, .5); b.box('black', -3.6, .16, hz - .63, .56, .56, .02); b.box('steel', -1.4, .925, hz - .34, .62, .02, .42); b.cyl('steel', -1.4, .94, hz - .12, .018, .018, .28, 8); b.box('steel', -1.4, 1.2, hz - .21, .03, .025, .2)
  b.box('steel', 1.2, 0, hz - .35, .74, 2, .66); b.box('dark', 1.2, .72, hz - .685, .7, .01, .006); b.solid(-5.55, hz - .66, 1.6, hz, 0, 2)
  // Bedroom.
  doubleBed(b, 4.4, -1.52, k.bed, k.wood); b.box(k.wood, 6.6, 0, -3.9, .7, 2.25, 1.9); for (let i = 0; i < 3; i++) b.box('dark', 6.244, .06, -4.85 + i * .64 + .3, .006, 2.12, .008); b.solid(6.2, -4.9, hx, -2.9, 0, 2.3); b.box('cream', 3.4, .004, -3.2, 2.4, .014, 1.3); frameOf(b, 1.88, 1.7, -3.2, 1.1, .75, EAST)
  // The headboard stands free in the room, on a low panelled wall.
  b.box(k.soft, 4.4, 0, -1.66, 3.1, 1.25, .12); b.solid(2.85, -1.75, 5.95, -1.6, 0, 1.3)
  // Bathroom: bath, basin with mirror, and the toilet.
  b.box('tile', 4.4, .001, 3.06, 5.14, .012, 3.84); b.box('tile', 4.4, 0, hz - .02, 5.1, 2.2, .03); b.box('white', 5.6, .02, hz - .5, 2.4, .56, .84); b.box('mist', 5.6, .56, hz - .5, 2.2, .03, .64); b.cyl('steel', 6.6, .6, hz - .5, .02, .02, .22, 8); b.solid(4.4, hz - .95, hx, hz, 0, .6)
  b.box(k.wood, 4.2, .35, 1.34, 1.3, .42, .46); b.box('white', 4.2, .77, 1.36, 1.34, .06, .5); b.box('steel', 4.2, 1.15, 1.14, 1.2, .85, .02); b.box('lamp', 4.2, 2.04, 1.17, 1.1, .03, .05); b.solid(3.5, 1.1, 4.9, 1.62, 0, .85); b.cyl('white', 6.5, 0, 1.9, .15, .2, .4, 16); b.box('white', 6.78, .38, 1.9, .2, .45, .42); b.solid(6.25, 1.65, hx, 2.15, 0, .85); b.box(k.soft, 3.7, .014, 3.5, .8, .02, .55)
}

// ---- State One -----------------------------------------------------------------------------------------------------------
const PITCH = 1.12, SILL = .92, TOP = 1.5
/** Leather armchair facing `heading`. */
function armchair(b, x, z, heading, m = 'ivory') {
  const s = Math.sin(heading), c = Math.cos(heading), part = (name, r, f, y, w, h, d, tilt = 0) => b.box(name, x + c * r + s * f, y, z + s * r - c * f, w, h, d, heading, tilt)
  part('dark', 0, 0, .02, .4, .1, .44); part(m, 0, 0, .12, .58, .32, .6); part(m, 0, -.3, .36, .58, .78, .14); part(m, 0, -.31, 1.1, .36, .18, .12); for (const k of [-1, 1]) { part(m, k * .33, -.02, .3, .1, .32, .56); part('wood', k * .33, .04, .62, .11, .02, .36) } part('gold', 0, .305, .3, .5, .012, .006)
  b.solid(x - .38, z - .38, x + .38, z + .38, 0, 1.2)
}
export function buildCabin(b) {
  const { hx, hz, height: H } = CABIN, bulk = [-11.2, -4.2, 5, 8.2]
  b.box('carpet', 0, -.2, 0, hx * 2, .2, hz * 2); for (const s of [-1, 1]) b.box('gold', s * 1.02, .001, 0, .025, .006, hz * 2 - .4)
  // Side walls with real windows: panels below, between and above, and a curved shoulder under the ceiling.
  const n = Math.floor((hz * 2 - 1) / PITCH), z0 = -n * PITCH / 2
  for (const s of [-1, 1]) {
    b.box('ivory', s * (hx + .05), 0, 0, .1, SILL, hz * 2); b.box('ivory', s * (hx + .05), TOP, 0, .1, .4, hz * 2); b.box('wood', s * (hx - .01), .3, 0, .03, .42, hz * 2); b.box('gold', s * (hx - .02), .73, 0, .02, .015, hz * 2)
    for (let i = 0; i <= n; i++) b.box('ivory', s * (hx + .05), SILL, z0 + i * PITCH, .1, TOP - SILL, PITCH - .46)
    for (let i = 0; i < n; i++) { const z = z0 + (i + .5) * PITCH; for (const y of [SILL - .03, TOP]) b.box('white', s * (hx - .01), y, z, .05, .03, .54); for (const q of [-1, 1]) b.box('white', s * (hx - .01), SILL, z + q * .245, .05, TOP - SILL, .03) }
    { const g = new THREE.BoxGeometry(.06, .82, hz * 2); g.rotateZ(s * .82); b.add('cream', g, s * (hx - .3), 2.14, 0) } b.box('lamp', s * (hx - .62), 2.41, 0, .05, .02, hz * 2 - 1)
  }
  b.box('cream', 0, H, 0, hx * 2, .1, hz * 2); for (let i = 0; i < 12; i++) b.box('lamp', 0, H - .012, -hz + 1.6 + i * 2.6, .5, .014, .12)
  for (const s of [-1, 1]) b.box('wood', 0, 0, s * (hz + .05), hx * 2, H, .1)
  // Bulkheads of walnut with a doorway in the middle.
  for (const z of bulk) { for (const s of [-1, 1]) { b.box('wood', s * (hx + .55) / 2 + s * 0, 0, z, hx - .55, H, .12); b.solid(s < 0 ? -hx : .55, z - .06, s < 0 ? -.55 : hx, z + .06, 0, H, 'building'); b.box('gold', s * .56, 0, z, .03, 2.12, .14) } b.box('wood', 0, 2.1, z, 1.1, H - 2.1, .12); b.box('gold', 0, 2.1, z, 1.14, .03, .14) }
  // Front: the bedroom, with the cockpit door behind it.
  { const z = -14.6; b.box('wood', -1.45, .06, z + 1.1, 1.8, .3, 2.1); b.box('white', -1.45, .36, z + 1.1, 1.74, .2, 2.06); b.box('navy', -1.45, .42, z + 1.45, 1.8, .17, 1.4); b.box('gold', -1.45, .592, z + .82, 1.8, .006, .1); b.box('leather', -1.45, .06, z - .02, 1.9, 1.2, .14); for (const s of [-1, 1]) b.box('white', -1.45 + s * .44, .56, z + .34, .7, .15, .42, 0, .12); b.solid(-2.4, z - .1, -.5, z + 2.2, 0, .75) }
  b.box('wood', 2.2, 0, -14.2, .9, 2.2, 1.7); b.box('gold', 1.74, 1, -14.2, .02, .24, .03); b.solid(1.7, -15.1, hx, -13.3, 0, 2.2); b.box('wood', 2.3, .7, -12.1, .7, .05, 1); b.box('steel', hx - .06, .98, -12.1, .02, .5, .7); b.solid(1.9, -12.7, hx, -11.5, 0, .8); b.cyl('lamp', 2.45, .75, -12.45, .08, .06, .16, 12)
  b.box('grey', 0, 0, -hz + .02, .9, 2.05, .08); b.box('steel', .3, 1, -hz + .09, .05, .16, .05); b.box('black', 0, 1.5, -hz + .07, .16, .1, .02); b.box('green', .4, 1.35, -hz + .08, .03, .03, .02)
  // The president's office: desk, chair, two seats for guests, flags and the seal.
  b.box('wood', -.9, .72, -7.2, 1.9, .06, .9); for (const s of [-1, 1]) b.box('wood', -.9 + s * .72, 0, -7.2, .42, .72, .78); b.box('wood', -.9, .14, -6.86, 1.1, .5, .04); b.box('gold', -.9, .28, -6.83, .28, .28, .012); b.box('leather', -.9, .782, -7.2, 1, .008, .56); b.solid(-1.9, -7.7, .1, -6.75, 0, .8)
  b.box('red', -.18, .78, -7.3, .18, .07, .2); b.box('red', -.18, .85, -7.3, .22, .045, .06); b.box('black', -1.2, .78, -7.1, .42, .02, .28); b.box('black', -1.2, .79, -6.98, .42, .27, .015, 0, .2); b.cyl('gold', -1.68, .78, -7.3, .07, .02, .26, 10); b.cyl('lamp', -1.68, 1.02, -7.3, .13, .07, .13, 14)
  armchair(b, -.9, -8.25, Math.PI, 'leather'); armchair(b, 1.95, -6.4, -EAST); armchair(b, 1.95, -8.6, -EAST); b.box('wood', 2.35, .5, -7.5, .55, .05, .8); b.solid(2.05, -7.9, hx, -7.1, 0, .6)
  for (const s of [-1, 1]) { b.cyl('gold', s < 0 ? -2.35 : .28, 0, -10.8, .13, .1, .06); b.cyl('gold', s < 0 ? -2.35 : .28, .06, -10.8, .016, .014, 2, 8); ['navy', 'white', 'gold'].forEach((m, i) => b.box(m, (s < 0 ? -2.35 : .28) + .06 + i * .09, .85, -10.78 + (i % 2) * .05, .1, 1.1, .06, (i - 1) * .3)) }
  b.add('gold', new THREE.CylinderGeometry(.42, .42, .03, 32), -1.55, 1.62, -11.12, 0, EAST); b.add('navy', new THREE.CylinderGeometry(.35, .35, .04, 32), -1.55, 1.62, -11.115, 0, EAST); for (const [x, h] of [[-.16, .24], [.16, .2], [0, .36]]) b.add('white', new THREE.ConeGeometry(.15, h, 3), -1.55 + x, 1.5 + h / 2, -11.08)
  // Lounge: sofas, a low table and the screen.
  couch(b, 'ivory', -2.12, -1.9, 3, EAST, { cushion: 'navy' }); couch(b, 'ivory', 2.12, -1.9, 3, -EAST, { cushion: 'gold' }); b.box('marble', 0, .36, -1.9, .62, .05, 1.3); b.cyl('gold', 0, 0, -1.9, .2, .1, .36, 16); b.solid(-.32, -2.56, .32, -1.24, 0, .42); b.cyl('steel', 0, .41, -2.1, .09, .07, .16, 14); b.ball('flower', 0, .66, -2.1, .15, .8); b.cyl('white', .12, .41, -1.5, .04, .05, .09, 12)
  b.box('black', -1.62, 1.12, -4.12, 1.5, .84, .03); b.pane('tv', -1.62, 1.54, -4.1, 1.44, .78, Math.PI); b.box('wood', 1.62, 0, -3.92, 1.7, .9, .42); b.pane('books', 1.62, 1.6, -4.13, 1.5, .9, Math.PI); b.solid(.75, -4.1, 2.5, -3.7, 0, .95)
  // Table for meetings.
  b.box('wood', -.35, .7, 2.6, 1.15, .06, 3); b.box('gold', -.35, .757, 2.6, .9, .006, 2.7); b.box('wood', -.35, .758, 2.6, .86, .007, 2.66); for (const q of [-.9, .9]) b.cyl('steel', -.35, 0, 2.6 + q, .26, .06, .7, 16); b.solid(-.95, 1.05, .25, 4.15, 0, .8)
  for (const z of [1.6, 2.6, 3.6]) { armchair(b, -1.55, z, EAST); armchair(b, .85, z, -EAST) } for (const z of [1.6, 2.6, 3.6]) for (const s of [-1, 1]) { b.box('white', -.35 + s * .32, .77, z, .2, .004, .28); b.cyl('steel', -.35 + s * .16, .77, z - .2, .025, .03, .09, 10) }
  // Entrance with the bar, and the crew's rows in the back.
  b.box('white', -hx + .02, 0, 6.6, .08, 2.05, 1.05); b.box('grey', -hx + .07, .02, 6.6, .03, 1.95, .92); b.box('red', -hx + .1, 1.02, 6.6, .05, .06, .42); b.box('lamp', -hx + .08, 2.1, 6.6, .03, .04, .8)
  b.box('wood', 2.15, 0, 6.6, .75, 1, 2.6); b.box('marble', 2.1, 1, 6.6, .95, .05, 2.7); b.box('gold', 1.76, .12, 6.6, .03, .03, 2.5); b.solid(1.6, 5.2, hx, 8, 0, 1.05); b.box('steel', 2.45, 1.05, 5.7, .4, .42, .4); for (let i = 0; i < 9; i++) { b.cyl(['leaf', 'gold', 'curtain'][i % 3], 2.5, 1.05, 6.4 + i * .14, .035, .035, .2, 8); b.cyl(['leaf', 'gold', 'curtain'][i % 3], 2.5, 1.25, 6.4 + i * .14, .013, .013, .1, 6) }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) for (const q of [0, .74]) armchair(b, s * (1.35 + q), 9.6 + i * 1.5, 0, i ? 'navy' : 'ivory')
}
/** A fighter seen from the cabin window: nose to -z. */
export function escortShape() {
  const parts = [], put = (g, x, y, z) => { const k = g.index ? g.toNonIndexed() : g; k.translate(x, y, z); parts.push(k) }
  const body = new THREE.CylinderGeometry(.72, .62, 9, 14); body.rotateX(EAST); put(body, 0, 0, .8); const nose = new THREE.ConeGeometry(.72, 4, 14); nose.rotateX(-EAST); put(nose, 0, 0, -5.7)
  const flat = (points, y, t) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z))), { depth: t, bevelEnabled: false }); g.rotateX(EAST); put(g, 0, y, 0) }
  flat([[0, -3], [4.5, 4.2], [4.5, 4.9], [0, 4.9]], -.1, .12); flat([[0, -3], [-4.5, 4.2], [-4.5, 4.9], [0, 4.9]], -.1, .12)
  const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[1.5, 0], [4.9, 0], [5.2, 2.7], [4.1, 2.7]].map(([z, y]) => new THREE.Vector2(z, y))), { depth: .1, bevelEnabled: false }); fin.rotateY(-EAST); put(fin, .05, .5, 0)
  const glass = new THREE.SphereGeometry(.5, 12, 8); glass.scale(1, .95, 2.6); put(glass, 0, .55, -2.9)
  return parts
}
