// The estate: mansion, showroom garage, forecourt with fountain, gardens, pool and gates. Mansion frame: x east, z south, front at -z.
import { HOUSE } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { GLOW } from './mesh.js'
import { P, DARK, IRON, GRANITE, WARM, lit, glassMat, put, reveal, storey, gable, flatRoof, glassRail } from './kit.js'
import { lightPool, wallWash, bollardLight, planter, hedge, gardenTree, tuft, boulder, steps, umbrella, handrail } from './props.js'
import { inside, glassWall, room, sofa, table, floorLamp, pendants, plantPot, shelves, bed, stair, chandelier, lounger, daySofa, firePit, pergola } from './luxury.js'
import { drawArea, helipad, line, ringMark } from './slabs.js'

const STONE = P.rubble(0xf4ede2), TIMBER = P.boards(0xb07b4e), METAL = P.seam(0x474d52), PALE = P.plaster(0xece7dd), LIME = P.ashlar(0xddd4c4), PAVE = P.paving(0xd4cbbc), BEAM = P.beam(0x8d6440), SOFFIT = P.boards(0xa8744a)
const F = .45, C1 = 4.35, L2 = 4.75, C2 = 7.8, R2 = 8.2 // Floor, ceiling, upper floor, its ceiling, roof deck.
const E = 8.9, RISE = 3.7 // Eaves and gable of the entrance hall.

// Walls by compass side; fn gets the length and a converter from frame coordinates to the position along the wall.
const north = (w, x0, x1, z, fn) => w.wall(x1, z, x0, z, l => fn(l, x => x1 - x))
const south = (w, x0, x1, z, fn) => w.wall(x0, z, x1, z, l => fn(l, x => x - x0))
const east = (w, x, z0, z1, fn) => w.wall(x, z1, x, z0, l => fn(l, z => z1 - z))
const west = (w, x, z0, z1, fn) => w.wall(x, z0, x, z1, l => fn(l, z => z - z0))
const glazed = (wall, opt = {}) => (w, { w: hw, h: hh }) => { reveal(w, wall, 0, 0, hw, hh, opt.r ?? .3, { floor: true }); glassWall(w, 0, hw, 0, hh, { z: -(opt.r ?? .3) + .14, ...opt }) }
/** Thin roof plate with a timber underside, dark edge and a warm light line under its front edge. */
function plate(w, x0, z0, x1, z1, y, t = .42, { edge = METAL, strip = 'n' } = {}) {
  w.both(() => w.box(edge, x0, y, z0, x1, y + t, z1, 'b')); w.noCast(() => {
    w.quad(SOFFIT, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], { shade: .8 })
    const l = lit(0xffd9a2, 3.2), o = .25
    if (strip.includes('n')) w.box(l, x0 + o, y - .015, z0 + o, x1 - o, y, z0 + o + .05, 'nsewt'); if (strip.includes('s')) w.box(l, x0 + o, y - .015, z1 - o - .05, x1 - o, y, z1 - o, 'nsewt'); if (strip.includes('e')) w.box(l, x1 - o - .05, y - .015, z0 + o, x1 - o, y, z1 - o, 'nsewt')
  })
}
const downlight = (w, x, y, z) => w.noCast(() => { w.box(lit(0xffe3b4, 7), x - .08, y - .02, z - .08, x + .08, y, z + .08, 'nsewt'); w.glow(x, y - .06, z, .8, WARM) })

export function buildHome(plan, w) {
  const { map } = plan, Y = map.pads.house.y, random = seeded(901), area = id => map.areas.find(a => a.id === id)
  const house = plan.zone('home-house', { x: -750, z: 714, near: 420, far: 5000 }), rooms = plan.zone('home-rooms', { x: -752, z: 712, near: 170, far: 0, shadow: false })
  const grounds = plan.zone('home-grounds', { x: -770, z: 685, near: 330, far: 5000 }), garden = plan.zone('home-garden', { x: -715, z: 700, near: 330, far: 5000 })
  const garage = plan.zone('home-garage', { x: HOUSE.garage.x, z: HOUSE.garage.z, near: 300, far: 5000 }), floor = plan.zone('home-garage-floor', { x: HOUSE.garage.x, z: HOUSE.garage.z, near: 220, far: 0, shadow: false })
  const slab = (x0, z0, x1, z1, y, surface = 'paving') => plan.ground.slab({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, y: Y + y, surface })
  floor.polished = true; plan.polished = { ceiling: 3.6, half: [8.9, 3.9], cell: 1.75 }

  buildGarage(w, garage, floor, Y)
  w.at(rooms, -750, Y, 714, 0, () => furnish(w, random))
  w.at(house, -750, Y, 714, 0, () => { buildHall(w); buildWings(w, random); buildGallery(w); buildTerraces(w, random) })
  // Walkable heights of steps and terraces (world coordinates).
  slab(-772, 699.7, -756, 705, F); slab(-770.5, 699.34, -757.5, 699.7, F); slab(-770.5, 698.98, -757.5, 699.34, .3); slab(-770.5, 698.62, -757.5, 698.98, .15)
  slab(-782, 723, -713, 740, F); slab(-718, 712, -687, 731, F); slab(-713, 694, -687, 712, F); slab(-755, 702.4, -723, 706, F)
  slab(-769, 740, -759, 740.36, .3); slab(-769, 740.36, -759, 740.72, .15); slab(-713.36, 700, -713, 706, .3); slab(-713.72, 700, -713.36, 706, .15)

  w.at(grounds, 0, 0, 0, 0, () => { drawArea(w, area('forecourt'), [], { m: P.setts(0xe6dccb), kerb: GRANITE }); drawArea(w, area('garage-apron'), [area('forecourt')], { m: P.paving(0xc4bbad) }); drawArea(w, area('estate-lane'), [area('forecourt')], { m: P.setts(0xd9cfbf), kerb: GRANITE }) })
  w.at(grounds, 0, Y + .06, 0, 0, () => buildForecourt(plan, w, random))
  w.at(grounds, 0, Y, 0, 0, () => buildGates(w, random, map, Y))
  w.at(garden, 0, 0, 0, 0, () => drawArea(w, area('house-helipad'), [], { m: P.concrete(0xa9aaa7), kerb: GRANITE }))
  w.at(garden, 0, Y, 0, 0, () => { const h = HOUSE.helipad; helipad(w, h.x, h.z, h.r, .06, { square: true }); buildPool(w, random); buildGardens(w, random) })
}

// ---- showroom garage, open to the north ----
function buildGarage(w, zone, floor, Y) {
  const G = HOUSE.garage, X = G.hx, Z = G.hz, H = G.height, always = GLOW.always
  w.at(floor, G.x, Y + .06, G.z, 0, () => w.noCast(() => {
    w.flat(P.flat(0x7d8285, { glow: .2, mode: always, rough: .22 }), -X, -Z, X, Z, 0)
  }))
  w.at(zone, G.x, Y + .06, G.z, 0, () => {
    const shown = (surface, color, glow = .3) => surface(color, { glow, mode: always })
    w.noCast(() => {
      // Light lines in the floor between the bays, and a threshold of dark stone.
      for (const x of [-4.675, 0, 4.675]) w.flat(P.flat(0xf4f8ff, { set: 'marks', glow: 1.8, mode: always }), x - .03, -Z + .5, x + .03, 2.2, .006)
      w.flat(P.flat(0x4b4e50, { set: 'marks' }), -X, -Z, X, -Z + .22, .005)
      // Ceiling with a honeycomb of light.
      w.quad(shown(P.boards, 0x5a4334, .3), [-X, H - .012, -Z], [X, H - .012, -Z], [X, H - .012, Z], [-X, H - .012, Z])
      const c = 1.75, R = c / Math.sqrt(3), done = new Set(), tube = P.flat(0xf3f8ff, { glow: 4.6, mode: always })
      for (let i = -7; i < 7; i++) for (let j = -3; j < 3; j++) for (const o of [0, .5]) {
        const x = (i + o) * c, z = (j + o) * c * Math.sqrt(3); if (Math.abs(x) > 8.1 || Math.abs(z) > 3.3) continue
        for (let k = 0; k < 6; k++) {
          const p = a => [x + Math.cos(a) * R, z + Math.sin(a) * R], a = p(Math.PI / 6 + k * Math.PI / 3), b = p(Math.PI / 6 + (k + 1) * Math.PI / 3), id = `${((a[0] + b[0]) * 50).toFixed(0)},${((a[1] + b[1]) * 50).toFixed(0)}`
          if (done.has(id)) continue; done.add(id)
          const nx = -(b[1] - a[1]) / R * .028, nz = (b[0] - a[0]) / R * .028, y = H - .07
          w.quad(tube, [a[0] - nx, y, a[1] - nz], [b[0] - nx, y, b[1] - nz], [b[0] + nx, y, b[1] + nz], [a[0] + nx, y, a[1] + nz], { n: [0, -1, 0] })
        }
      }
      // West wall: stone with a light wash from above; east side: glass to the gallery.
      w.quad(shown(P.rubble, 0xf4ede2, .6), [-X, 0, Z], [-X, 0, -Z], [-X, H, -Z], [-X, H, Z], { shade: [.6, .6, 1.15, 1.15] })
      w.box(P.flat(0xfff0d4, { glow: 4, mode: always }), -X, H - .05, -Z + .3, -X + .05, H - .01, Z - .3, 'wt')
      w.frame([0, 0, 1], [0, 1, 0], [-1, 0, 0], X, 0, -Z, 0, () => glassWall(w, 0, Z * 2, 0, H, { n: 4, z: .08 }))
    })
    north(w, -X, X, Z, len => backWall(w, len, H, shown))
    // Outer shell. The roof reaches over the front as a deep canopy.
    w.both(() => { w.box(STONE, -X - .5, -.3, -Z - 1.8, -X, H, Z + .4, 'te'); w.box(PALE, -X, -.3, Z, X + 16.8, H, Z + .4, 'tn') })
    w.noCast(() => w.quad(STONE, [-X, 0, -Z], [-X, 0, -Z - 1.8], [-X, H, -Z - 1.8], [-X, H, -Z]))
    plate(w, -X - 1.1, -Z - 2.4, X + 16.8, Z + 1, H, .62)
    for (let i = 0; i < 9; i++) downlight(w, -8.6 + i * 2.15, H, -Z - 1.1)
    // Roof garden.
    w.noCast(() => w.flat(P.deck(0xa98660), -X - .6, -Z - 1.9, X + 16.8, Z + .5, H + .635)); w.farOnly(() => w.flat(P.deck(0xa98660), -X - .6, -Z - 1.9, X + 16.8, Z + .5, H + .66))
    north(w, -X - .8, X + 16.6, -Z - 2.1, len => glassRail(w, 0, len, H + .62, 0)); west(w, -X - .8, -Z - 2.1, Z + .7, len => glassRail(w, 0, len, H + .62, 0)); south(w, -X - .8, X + 16.6, Z + .7, len => glassRail(w, 0, len, H + .62, 0))
    const r = seeded(77); for (const x of [-8, -2, 4, 10, 16, 22]) w.in(x, H + .62, Z - .4, 0, () => planterBox(w, 0, 0, 3.4, .8, .55, r))
    w.in(3, H + .63, -2, 0, () => { sofa(w, 0, 1.2, 0, 3, 0xd9d2c4, P.fabric(0xd9d2c4)); sofa(w, -2.4, -.6, Math.PI / 2, 2.2, 0xd9d2c4, P.fabric(0xd9d2c4)); w.block(P.concrete(0x8c8880), 0, 0, -.4, 1.4, .36, .8) })
    w.solid(-X - .5, -Z - 1.8, -X, Z + .4, -1, H + .62); w.solid(-X - .5, Z, X, Z + .4, -1, H + .62); w.solid(X, -Z, X + .16, Z, -1, H + .62)
    w.solid(-X, Z - .62, X, Z, 0, 1, 'prop'); w.solid(-X - 1.1, -Z - 2.4, X + 16.8, Z + 1, H, H + .62, 'building', true)
    west(w, -X - .5, -Z - 1.8, Z + .4, len => { for (const x of [2, 5.5, 9]) if (x < len) wallWash(w, x, 1.5, 1.6, 2.2) })
  })
}
function backWall(w, len, H, shown) {
  const slat = shown(P.boards, 0x6b4c36, .34), graphite = shown(P.flat, 0x2a2d30, .3), top = shown(P.beam, 0xc79a69, .4), white = P.flat(0xfff3dc, { glow: 4, mode: GLOW.always })
  w.noCast(() => {
    w.pane(slat, 0, 0, len, H, 0, { shade: [.7, .7, 1.2, 1.2] })
    w.box(white, .2, H - .16, 0, len - .2, H - .12, .1, 'n')
    // Cabinet run with chrome handles and an oak worktop.
    w.box(graphite, 0, .1, 0, len, .92, .58, 'nb'); w.box(DARK, 0, 0, 0, len, .1, .5, 'nb'); w.box(top, 0, .92, 0, len, .97, .62, 'nb'); w.box(white, .1, .885, .585, len - .1, .905, .6, 'nt')
    const n = 16, line = P.flat(0x0c0d0e), chrome = P.metal(0xdfe4e8, { glow: .25, mode: GLOW.always })
    for (let i = 0; i < n; i++) {
      const a = i * len / n, b = (i + 1) * len / n; w.pane(line, a - .008, .1, a + .008, .9, .584)
      const rows = i % 3 === 1 ? 4 : 1; for (let k = 0; k < rows; k++) { const y1 = .9 - k * .8 / rows; if (k) w.pane(line, a, y1 - .006, b, y1 + .006, .584); w.box(chrome, a + .18, y1 - .1, .58, b - .18, y1 - .075, .62, 'n') }
    }
    // Lit niches behind the outer bays, tools behind the second, sign in the middle.
    const frame = (x0, y0, x1, y1) => { w.box(white, x0 - .05, y0 - .05, 0, x1 + .05, y1 + .05, .03, 'n'); w.box(DARK, x0 - .03, y0 - .03, 0, x1 + .03, y1 + .03, .06, 'n') }
    for (const c of [2.6, 16.6]) { frame(c - 1.9, 1.25, c + 1.9, 2.7); put(w, 'pegboard', c - 1.9, 1.25, c + 1.9, 2.7, .065) }
    frame(8.05, 2.5, 11.15, 3); put(w, 'garage', 8.05, 2.5, 11.15, 3, .07, { glow: 1.2, mode: GLOW.always })
    for (const [name, x0, x1] of [['art0', 5.3, 7.3], ['art0', 11.9, 13.9]]) { frame(x0, 1.45, x1, 2.45); put(w, name, x0, 1.45, x1, 2.45, .07) }
    // Shelf with wheels and helmets under the sign.
    w.box(top, 8.05, 1.42, 0, 11.15, 1.46, .4, 'n'); w.box(white, 8.05, 1.4, .02, 11.15, 1.42, .06, 'nt')
    for (let i = 0; i < 4; i++) { const x = 8.45 + i * .78, y = 1.8, tyre = shown(P.flat, 0x17191a, .2); w.frame([1, 0, 0], [0, 0, 1], [0, -1, 0], x, y, .04, 0, () => { w.lathe(tyre, 0, 0, [[.2, 0], [.33, 0], [.34, .05], [.34, .2], [.31, .24], [.23, .24]], 18); w.lathe(chrome, 0, 0, [[.23, .22], [.2, .14], [.06, .17], [.001, .2]], 12); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; w.bar(chrome, [Math.cos(a) * .05, .2, Math.sin(a) * .05], [Math.cos(a) * .22, .21, Math.sin(a) * .22], .014, 4) } }) }
    for (const [x, c] of [[5, 0xc12a22], [7.6, 0xe8e6df], [11.6, 0x24507e], [14.2, 0xe0a823]]) { w.lathe(shown(P.flat, c, .3), x, .3, [[.12, .97], [.15, 1.06], [.15, 1.16], [.1, 1.25], [.001, 1.28]], 12); w.pane(P.flat(0x101315, { rough: .2 }), x - .1, 1.07, x + .1, 1.15, .455) }
    w.block(shown(P.flat, 0xb7261e, .3), 9.6, .97, .3, .7, .3, .36); w.block(chrome, 9.6, 1.27, .3, .3, .05, .05)
  })
}

// ---- entrance hall: glazed gable behind a tall portico ----
function buildHall(w) {
  const x0 = -22, x1 = -6, c = -14, front = -9, back = 11, k = RISE / 8, y = x => E + RISE - Math.abs(x - c) * k
  const gableGlass = () => {
    // Wall frame of the gable end, 16 m wide with its middle at 8.
    storey(w, 16, F, E, LIME, [{ x: 1, w: 14, y: 0, h: E - F, fill: (q, h) => { reveal(q, LIME, 0, 0, h.w, h.h, .4); glassWall(q, 0, h.w, 0, h.h, { n: 7, rails: [3.1, 5.9], z: -.2, t: .1 }) } }])
    w.noCast(() => {
      const g = glassMat(0x6f8a92, .1); w.quad(g, [1, E, -.25], [15, E, -.25], [8, E + 7 * k, -.25], [8, E + 7 * k, -.25], { n: [0, 0, 1] })
      for (const x of [-6, -4, -2, 0, 2, 4, 6]) w.box(DARK, 8 + x - .05, E, -.34, 8 + x + .05, E + (7 - Math.abs(x)) * k, -.17, 'nbt')
      for (const s of [-1, 1]) { const q = (a, b, z) => [8 + s * a, b, z]; const p = [q(8, E, 0), q(7, E, 0), q(0, E + 7 * k, 0), q(0, E + 8 * k, 0)]; w.quad(LIME, ...(s < 0 ? p : [p[1], p[0], p[3], p[2]]), { n: [0, 0, 1] }) }
    })
    w.box(BEAM, .3, E - .22, -.1, 15.7, E + .1, .12, 'n')
  }
  north(w, x0, x1, front, gableGlass); south(w, x0, x1, back, gableGlass)
  for (const [side, x] of [[west, x0], [east, x1]]) side(w, x, front, back, len => { w.both(() => w.pane(LIME, 0, 0, len, E, 0)) })
  w.farOnly(() => { north(w, x0, x1, front, () => w.pane(P.farModern(0xd8cfc0), 0, 0, 16, E, 0, { uv: [0, 0, 5, 3] })); south(w, x0, x1, back, () => w.pane(P.farModern(0xd8cfc0), 0, 0, 16, E, 0, { uv: [0, 0, 5, 3] })) })
  w.in(c, 0, -.75, Math.PI / 2, () => gable(w, { a: 10, b: 8, y: E, rise: RISE, eave: 1.5, verge: 3.75, m: METAL, soffit: SOFFIT, edge: P.seam(0x33383c), t: .34 }))
  // Portico: stone piers, timber posts, truss.
  const zc = -13.4
  for (const x of [x0 + .6, -17.2, -10.8, x1 - .6]) {
    w.box(STONE, x - .55, 0, zc - .55, x + .55, 3.2, zc + .55, 'b'); w.box(GRANITE, x - .62, 3.2, zc - .62, x + .62, 3.34, zc + .62, '')
    for (const [a, b] of [[-.2, -.2], [.2, -.2], [-.2, .2], [.2, .2]]) w.box(BEAM, x + a - .12, 3.34, zc + b - .12, x + a + .12, y(x) - .35, zc + b + .12, 'b')
    w.solid(x - .55, zc - .55, x + .55, zc + .55, 0, 8.5)
    north(w, x - .5, x + .5, zc - .56, () => wallWash(w, .5, 1.4, .8, 2.2)); w.noCast(() => w.glow(x, .7, zc - .75, .8, WARM))
  }
  w.box(BEAM, x0 - 1, E - .5, zc - .2, x1 + 1, E - .02, zc + .2, ''); w.box(BEAM, c - .18, E, zc - .16, c + .18, y(c) - .2, zc + .16, 'tb')
  for (const s of [-1, 1]) { w.bar(BEAM, [c + s * 5.4, E, zc], [c + s * 1.2, y(c + 1.2) - .3, zc], .15, 4); w.bar(BEAM, [c + s * 3.2, E, zc], [c + s * 3.2, y(c + 3.2) - .2, zc], .13, 4) }
  for (const x of [-19.4, -14, -8.6]) for (const z of [-11.4, -10]) downlight(w, x, y(x) - .02, z)
  // Doors: bronze pair in the glass front, with lanterns.
  w.box(P.beam(0x5b3d28), c - 1.5, F, front - .16, c - .03, F + 3, front + .1, 'b'); w.box(P.beam(0x5b3d28), c + .03, F, front - .16, c + 1.5, F + 3, front + .1, 'b')
  w.noCast(() => { for (const s of [-1, 1]) { w.box(P.metal(0xcaa66a), c + s * .22 - .03, F + .7, front - .28, c + s * .22 + .03, F + 2.4, front - .22, ''); for (let i = 0; i < 5; i++) w.box(P.beam(0x4a3020), c + s * .8 - .55, F + .3 + i * .54, front - .19, c + s * .8 + .5, F + .72 + i * .54, front - .16, 's') } for (const s of [-1, 1]) { w.block(DARK, c + s * 2.4, F + 2, front - .3, .26, .6, .26, ''); w.block(lit(0xffd59a, 6), c + s * 2.4, F + 2.06, front - .3, .28, .46, .28); w.glow(c + s * 2.4, F + 2.3, front - .5, 2, WARM) } })
  // Platform and steps.
  w.both(() => w.box(LIME, x0, -.2, -14.3, x1, F, front, 'bs')); steps(w, -20.5, -7.5, -15.38, 3, { m: LIME }); w.noCast(() => { w.flat(PAVE, x0, -14.3, x1, front, F + .008); for (let i = 0; i < 2; i++) w.box(lit(0xffd59a, 2.4), -20.4, .1 + i * .15, -15.39 + i * .36, -7.6, .125 + i * .15, -15.38 + i * .36, 'sewtb') })
  lightPool(w, c, -12, 7, WARM, F + .03); lightPool(w, c, -17.5, 7, WARM, .09, 4)
  const r = seeded(12); for (const x of [-21, -7]) w.in(x, 0, -15.6, 0, () => planter(w, r, { s: 1.1, tall: 2.7, tub: P.concrete(0x55575a) }))
  w.solid(x0, front, x1, back, 0, E); w.solid(-16, -12, -12, 9, E, E + RISE)
}

// ---- west wing, long east wing with a floating timber storey, roof pavilion ----
function buildWings(w, random) {
  // West wing: stone below, timber above.
  const windows = (list, wall, opt) => list.map(([a, b, y, h]) => ({ x: a, w: b - a, y, h, fill: glazed(wall, opt) }))
  north(w, -32, -22, -8, () => { storey(w, 10, 0, L2, STONE, windows([[1.2, 4.4, 1, 2.9], [5.6, 8.8, 1, 2.9]], STONE), { ground: true, far: { m: P.farModern(0xb9ad9a), bays: 3 } }); storey(w, 10, L2, R2 + .6, TIMBER, windows([[1, 9, .5, 2.5]], TIMBER, { n: 5, r: .5 }), { far: { m: P.farModern(0x9a6d48), bays: 3 } }) })
  south(w, -32, -22, 9, () => { storey(w, 10, 0, L2, STONE, windows([[1, 9, F, 3.4]], STONE, { n: 4 }), { ground: true, far: { m: P.farModern(0xb9ad9a), bays: 3 } }); storey(w, 10, L2, R2 + .6, TIMBER, windows([[1.4, 4.4, .1, 2.7], [5.6, 8.6, .1, 2.7]], TIMBER, { n: 2 }), { far: { m: P.farModern(0x9a6d48), bays: 3 } }) })
  west(w, -32, -8, 9, () => { storey(w, 17, 0, L2, STONE, [], { ground: true, far: { m: STONE, bays: 6 } }); storey(w, 17, L2, R2 + .6, TIMBER, windows([[3, 4.2, .4, 2.6], [8, 9.2, .4, 2.6], [12.8, 14, .4, 2.6]], TIMBER, { n: 1 }), { far: { m: P.farPlain(0x9a6d48), bays: 5 } }) })
  flatRoof(w, -32, -8, -22, 9, R2, { wall: TIMBER, parapet: .6, coping: METAL, deck: P.gravel(0xbab4a8) })
  room(w, -31.7, -7.5, -22.2, 1, F, C1, { open: 'n' }); room(w, -31.7, 1, -22.2, 8.6, F, C1, { open: 's' }); room(w, -31.7, -7.4, -22.2, 1, L2, C2, { open: 'n' }); room(w, -31.7, 1, -22.2, 8.6, L2, C2, { open: 's' })
  w.solid(-32, -8, -22, 9, 0, R2, 'building', true)

  // Ground floor of the east wing: long glass front between stone.
  north(w, -6, 26, -8, (len, at) => {
    const g = { n: 9, rails: [], r: .35 }
    storey(w, len, 0, L2, STONE, [{ x: at(25), w: 5.6, y: F, h: C1 - F, fill: glazed(STONE, { n: 3 }) }, { x: at(17), w: 20.4, y: F, h: C1 - F, fill: glazed(STONE, g) }], { ground: true, far: { m: P.farModern(0xb9ad9a), bays: 9 } })
  })
  south(w, -6, 26, 9, (len, at) => storey(w, len, 0, L2, STONE, [{ x: at(-3.4), w: 20.4, y: F, h: C1 - F, fill: glazed(STONE, { n: 9 }) }, { x: at(19), w: 5.6, y: F, h: C1 - F, fill: glazed(STONE, { n: 3 }) }], { ground: true, far: { m: P.farModern(0xb9ad9a), bays: 9 } }))
  // Upper floor: a deep frame that floats 1.9 m over the terrace, with sliding louvre screens.
  const fz = -9.9, bz = 10.6, a = -6, b = 26, frame = P.plaster(0xf1ede5)
  w.both(() => { w.box(frame, a, L2 - .42, fz, b, L2, bz, ''); w.box(frame, a, C2, fz, b, R2, bz, ''); w.box(frame, a, L2, fz, a + .4, C2, bz, 'tb'); w.box(frame, b - .4, L2, fz, b, C2, bz, 'tb') })
  w.noCast(() => { for (const [z0, z1] of [[fz + .15, -8.02], [9.02, bz - .15]]) w.quad(SOFFIT, [a, L2 - .425, z0], [b, L2 - .425, z0], [b, L2 - .425, z1], [a, L2 - .425, z1], { shade: .85 }); w.quad(SOFFIT, [a + .4, C2 - .005, fz + .1], [b - .4, C2 - .005, fz + .1], [b - .4, C2 - .005, -8], [a + .4, C2 - .005, -8], { shade: .9 }) })
  for (let i = 0; i < 8; i++) { downlight(w, -3.6 + i * 3.9, L2 - .43, -8.9); downlight(w, -3.6 + i * 3.9, C2 - .01, -8.9); downlight(w, -3.6 + i * 3.9, L2 - .43, 9.8) }
  const upper = (len, at) => {
    storey(w, len, L2, C2, TIMBER, [[-4.6, 3.2], [4.2, 12.6], [13.6, 16.6], [19.8, 24.6]].map(([p, q]) => { const s = Math.min(at(p), at(q)); return { x: s, w: q - p, y: .06, h: C2 - L2 - .12, fill: glazed(TIMBER, { r: .16 }) } }).sort((p, q) => p.x - q.x), { far: { m: P.farModern(0x9a6d48), bays: 9 } })
  }
  north(w, a + .4, b - .4, -8, upper); south(w, a + .4, b - .4, 9, upper)
  north(w, a + .4, b - .4, fz + .12, len => { glassRail(w, 0, len, L2, 0); for (const x of [1.4, 9.8, 13, 27]) { w.box(DARK, x, L2 + .04, .16, x + 1.9, C2 - .04, .2, ''); for (let i = 0; i < 9; i++) w.box(TIMBER, x + .06 + i * .205, L2 + .08, .13, x + .17 + i * .205, C2 - .08, .24, 'nbt') } })
  south(w, a + .4, b - .4, bz - .12, len => glassRail(w, 0, len, L2, 0))
  // Stone chimney tower that ties the storeys together.
  w.both(() => w.box(STONE, 17, 0, -8.5, 19.4, 13.4, -5.4, 'b')); w.box(METAL, 16.85, 13.4, -8.65, 19.55, 13.56, -5.25, ''); w.box(DARK, 17.6, 13.56, -7.6, 18.8, 14, -6.3)
  north(w, 17, 19.4, -8.52, () => { wallWash(w, 1.2, 2, 1.8, 3.4); wallWash(w, 1.2, 9.6, 1.6, 3) })
  flatRoof(w, a, fz, b, bz, R2, { wall: frame, parapet: .12, coping: METAL, deck: P.deck(0xb08d68), t: .3 })
  north(w, a + .2, b - .2, fz + .3, len => glassRail(w, 0, len, R2 + .12, 0)); south(w, a + .2, b - .2, bz - .3, len => glassRail(w, 0, len, R2 + .12, 0)); east(w, b - .3, fz + .3, bz - .3, len => glassRail(w, 0, len, R2 + .12, 0))
  w.solid(-6, -8, 26, 9, 0, L2 - .4); w.solid(a, fz, b, bz, L2 - .42, R2, 'building', true); w.solid(17, -8.5, 19.4, -5.4, 0, 13.5)
  // Roof pavilion: glass on all sides under a thin plate.
  const p0 = 2, p1 = 17, q0 = -4.6, q1 = 6.6, py = R2 + .02, ph = 2.85
  room(w, p0 + .1, q0 + .1, p1 - .1, q1 - .1, py, py + ph, { open: 'nsew' })
  north(w, p0, p1, q0, len => glassWall(w, 0, len, py, py + ph, { n: 6 })); south(w, p0, p1, q1, len => glassWall(w, 0, len, py, py + ph, { n: 6 })); west(w, p0, q0, q1, len => glassWall(w, 0, len, py, py + ph, { n: 4 })); w.both(() => w.box(STONE, p1 - .3, py, q0 + 1, p1, py + ph, q1, 'bt'))
  w.farOnly(() => w.box(P.farModern(0x8d8a84), p0, py, q0, p1, py + ph, q1, 'bt'))
  plate(w, p0 - 1.7, q0 - 1.9, p1 + 1.2, q1 + 1.9, py + ph, .34, { strip: 'nse' }); w.solid(p0, q0, p1, q1, py, py + ph + .34, 'building', true)
  for (const [x, z] of [[-3.6, -7.6], [-3.6, 6], [21.6, -7.6], [21.6, 8]]) w.in(x, R2 + .02, z, 0, () => planterBox(w, 0, 0, 2.6, .9, .6, random))
  w.in(22.4, R2 + .02, 0, 0, () => { sofa(w, 0, 1.8, 0, 3, 0xd9d2c4, P.fabric(0xdcd5c7)); sofa(w, 1.9, -.2, -Math.PI / 2, 2.4, 0xd9d2c4, P.fabric(0xdcd5c7)); firePitLow(w, 0, 0) })
  // Low stone end with a roof terrace, next to the pool.
  const side = (len, holes) => storey(w, len, 0, L2 + .5, STONE, holes, { ground: true, far: { m: STONE, bays: 3 } })
  north(w, 26, 32, -9, len => side(len, [{ x: 1.4, w: 3.2, y: 1, h: 2.7, fill: glazed(STONE, { n: 2 }) }])); south(w, 26, 32, 9, len => side(len, [{ x: 1.2, w: 3.6, y: F, h: 3.2, fill: glazed(STONE, { n: 2 }) }]))
  east(w, 32, -9, 9, len => side(len, [{ x: 2.4, w: 13.2, y: F, h: 3.5, fill: glazed(STONE, { n: 6 }) }]))
  room(w, 26.2, -8.6, 31.7, 8.6, F, C1, { open: 'nse' }); flatRoof(w, 26, -9, 32, 9, L2, { wall: STONE, parapet: .5, coping: METAL, deck: P.deck(0xb08d68) }); w.solid(26, -9, 32, 9, 0, L2, 'building', true)
  east(w, 31.8, -8.8, 8.8, len => glassRail(w, 0, len, L2 + .5, 0, { h: .6 })); w.in(29, L2 + .02, 0, 0, () => { umbrella(w, 0xe9e3d6, 1.9, 2.8) })
}
const planterBox = (w, x, z, sx, sz, h, random) => { w.block(P.concrete(0x6b6a67), x, 0, z, sx, h, sz, 'bt'); w.noCast(() => { w.flat(P.gravel(0x54412f), x - sx / 2 + .05, z - sz / 2 + .05, x + sx / 2 - .05, z + sz / 2 - .05, h - .04); for (let i = 0; i < sx / .55; i++) { const px = x - sx / 2 + .35 + i * .55; if (i % 3 === 1) w.blob(P.leaf(0x55753c), px, h + .22, z, [.36, .34, .34], { seg: 7, rows: 4, jitter: .3, random }) ; else tuft(w, px, z, .75, random, i % 2 ? 0xa8a268 : 0x86955a, h - .05) } }) }
const firePitLow = (w, x, z) => { w.block(P.concrete(0x7d7a74), x, 0, z, 1.3, .4, .8); w.noCast(() => { for (let i = 0; i < 6; i++) w.lathe(lit(0xff8a2a, 5), x - .4 + i * .16, z, [[.07, .4], [.06, .5], [.001, .62 + (i % 3) * .07]], 5); w.glow(x, .62, z, 2, 0xff9440) }) }

// ---- glazed gallery between garage and house (its roof belongs to the garage) ----
function buildGallery(w) {
  const x0 = -48.2, x1 = -32, z0 = -4, z1 = 6.4, top = 3.66
  w.both(() => w.box(LIME, x0, -.2, z0 - .5, x1, F, z0, 'bs')); north(w, x0, x1, z0, len => { glassWall(w, 0, len, F, top, { n: 7 }) }); w.farOnly(() => north(w, x0, x1, z0, len => w.pane(P.farModern(0xb9ad9a), 0, 0, len, top, 0, { uv: [0, 0, 5, 1] })))
  room(w, x0, z0 + .1, x1 - .05, z1, F, top, { open: 'nw', back: inside(P.boards, 0x8b5f3e, .75) })
  w.box(LIME, x0, -.2, z0, x0 + .1, F, z1, 'nsbt') // Closes the floor edge seen through the garage glass.
  w.solid(x0, z0 - .1, x1, z1 + .4, 0, 4.2)
}

// ---- things seen through the glass (their own zone, only drawn when close) ----
function furnish(w, random) {
  w.noCast(() => {
    // Hall: marble, stair, chandelier, sloping timber ceiling.
    const c = -14, k = RISE / 8, z0 = -8.7, z1 = 3, marble = inside(P.ashlar, 0xe4dccd, .8), timber = inside(P.boards, 0xa8744a, .75)
    room(w, -21.6, z0, -6.4, z1, F, E, { open: 'n', floor: marble, back: timber, ceiling: null })
    for (const s of [-1, 1]) { const p = [[c + s * 7.6, E, z0], [c + s * 7.6, E, z1], [c, E + 7.6 * k, z1], [c, E + 7.6 * k, z0]]; w.quad(timber, ...(s > 0 ? p : [p[1], p[0], p[3], p[2]]), { shade: .9 }) }
    w.quad(timber, [-6.4, E, z1], [-21.6, E, z1], [c, E + 7.6 * k, z1], [c, E + 7.6 * k, z1], { n: [0, 0, -1] })
    stair(w, -20.6, .6, -11, 2.4, F, L2); w.box(inside(P.beam, 0xb98a5c, .7), -11, L2 - .3, -.4, -6.4, L2, z1, ''); w.quad(glassMat(0xa8c4c8, .12), [-6.4, L2, -.4], [-11, L2, -.4], [-11, L2 + 1, -.4], [-6.4, L2 + 1, -.4])
    chandelier(w, c, 7.4, -4.2, 1.5); w.flat(inside(P.fabric, 0x8a3a2c, .6), c - 2, -7.6, c + 2, -1.4, F + .02)
    w.in(0, F, 0, 0, () => { plantPot(w, -20.6, -7.6, 2.4, random); plantPot(w, -7.4, -7.6, 2.4, random); table(w, c, -3.6, 1.6, 1.6, .8); w.lathe(inside(P.flat, 0xd9d4c8, .6), c, -3.6, [[.12, .8], [.2, .95], [.16, 1.2], [.07, 1.3]], 10); w.blob(inside(P.flowers, 0xf1e3ea, .7), c, 1.6, -3.6, [.4, .36, .4], { seg: 8, rows: 5, jitter: .3, random }) })
    north(w, -10.6, -7, 2.98, () => put(w, 'art1', .8, 5.3, 2.9, 7.5, .02, { glow: 0 }))
    room(w, -21.6, 3.2, -6.4, 10.7, F, E, { open: 's', floor: marble, back: timber }); w.in(0, F, 0, 0, () => { table(w, c, 7.4, 5.2, 1.4); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) w.block(inside(P.fabric, 0xcdbfa9, .6), c - 2 + i, .1, 7.4 + s * 1.1, .5, .85, .5) }); pendants(w, c - 2.6, c + 2.6, 7.4, 4.4, 5, 1.7)
    // Living room and kitchen on the north side.
    const wall = inside(P.boards, 0x8b5f3e, .75)
    room(w, -5.6, -7.7, 17, 1, F, C1, { open: 'n', back: wall }); room(w, 19.4, -7.7, 25.8, 1, F, C1, { open: 'n' })
    w.in(0, F, 0, 0, () => {
      north(w, -5.6, 17, .98, (len, at) => { shelves(w, at(3.4), at(-4.8), .3, 3.2); w.box(inside(P.rubble, 0xf4ede2, .85), at(9.4), 0, 0, at(4.6), C1 - F, .5, 'n'); w.box(P.flat(0x0d0d0d), at(8.6), .35, .4, at(5.4), 1.15, .52, 'n'); w.box(lit(0xff8f35, 3.2, GLOW.interior), at(8.3), .42, .5, at(5.7), .62, .53, 'n'); put(w, 'art1', at(12.6), .9, at(10.8), 2.8, .03) })
      sofa(w, 7, -2.6, Math.PI, 4.2); sofa(w, 3.8, -4.4, Math.PI / 2, 3); sofa(w, 10.4, -4.4, -Math.PI / 2, 3); w.block(inside(P.beam, 0x4e3524, .5), 7, .1, -4.6, 1.8, .3, 1.1); w.flat(inside(P.fabric, 0xb9ab97, .6), 3, -6.4, 11, -2.2, .02)
      floorLamp(w, 11.8, -2.4); floorLamp(w, 1.6, -6.2); plantPot(w, -4.6, -6.6, 2.1, random); plantPot(w, 15.9, -6.8, 2.2, random); table(w, -2, -4.4, 1.1, 2.6)
      w.block(inside(P.ashlar, 0xe9e4da, .8), 22.6, 0, -4, 3.6, .95, 1.1); w.block(inside(P.flat, 0x2c3033, .5), 22.6, 0, .6, 5.6, 2.3, .6)
    }); pendants(w, 21, 24.2, -4, C1, 3, 1.5); pendants(w, -3, -1, -4.4, C1, 2, 1.5)
    // Lounge on the terrace side.
    room(w, -5.6, 1.2, 17, 8.7, F, C1, { open: 's', back: wall }); room(w, 19.4, 1.2, 25.8, 8.7, F, C1, { open: 's' })
    w.in(0, F, 0, 0, () => { sofa(w, 2, 4, 0, 4); sofa(w, 5, 5.8, Math.PI / 2 + Math.PI, 2.6); w.block(inside(P.beam, 0x4e3524, .5), 2, .1, 6, 1.6, .3, 1); floorLamp(w, -.8, 3.2); w.block(inside(P.flat, 0x2a5a46, .7), 12, .72, 5, 2.8, .16, 1.5); w.block(inside(P.beam, 0x5b3d28, .6), 12, 0, 5, 2.4, .72, 1.1); south(w, -5, 16, 1.25, () => { put(w, 'art1', 2, 1, 3.6, 2.7, .02); put(w, 'art0', 8, 1.1, 11, 2.6, .02) }); plantPot(w, 15.8, 7.8, 2.1, random) }); pendants(w, 10.6, 13.4, 5, C1, 3, 1.3)
    // Bedrooms upstairs.
    for (const [p, q, open] of [[-5.5, 3.6, 0], [3.8, 13, 1], [13.2, 17, 2], [19.4, 25.5, 0]]) {
      room(w, p, -7.8, q, 1, L2, C2, { open: 'n', back: p > 13 ? undefined : wall }); room(w, p, 1.2, q, 8.8, L2, C2, { open: 's' })
      w.in(0, L2, 0, 0, () => { const m = (p + q) / 2; if (open === 0) { bed(w, m, -.4, 0); bed(w, m, 2.6, Math.PI) } else if (open === 1) { sofa(w, m, -2, Math.PI, 3.2); floorLamp(w, m + 2.6, -2); sofa(w, m, 4, 0, 3.2); floorLamp(w, m - 2.6, 4) } else plantPot(w, m, -5.5, 2, random) })
    }
    w.in(0, L2, 0, 0, () => { bed(w, -27, -.6, 0); floorLamp(w, -24, -1) }); w.in(0, F, 0, 0, () => { sofa(w, -27, -2, Math.PI, 3); floorLamp(w, -24.4, -2.4); north(w, -31, -23, .95, () => shelves(w, .6, 7.4, .2, 3.2)); table(w, -27, 5, 2.4, 1.2) })
    // Bar in the roof pavilion, spa next to the pool, art in the gallery.
    w.in(0, R2 + .03, 0, 0, () => { w.block(inside(P.beam, 0x6d4a30, .6), 14, 0, 1.6, .8, 1.1, 6); sofa(w, 6, 3.4, 0, 4); sofa(w, 6, -2, Math.PI, 4); w.block(inside(P.ashlar, 0xe9e4da, .8), 6, .05, .8, 2, .32, 1.2); floorLamp(w, 3, 4) }); pendants(w, 13.99, 14.01, .2, R2 + 2.8, 1, 1); pendants(w, 13.99, 14.01, 3, R2 + 2.8, 1, 1)
    w.in(0, F, 0, 0, () => { w.block(inside(P.water, 0x6fd8dc, .9), 29.6, 0, -4, 2.6, .55, 2.6); sofa(w, 28, 4, -Math.PI / 2 + Math.PI, 3); plantPot(w, 27, -7.6, 2.2, random)
      north(w, -48.2, -32, 6.38, () => { put(w, 'art0', 2, .7, 5.4, 2.4, .03); put(w, 'art1', 7, .6, 8.7, 2.5, .03); put(w, 'art1', 9.4, .6, 11.1, 2.5, .03); shelves(w, 12.2, 15.6, .1, 2.9) }); sofa(w, -40, 2.4, Math.PI, 3.6); w.block(inside(P.beam, 0x4e3524, .5), -40, .1, .6, 1.5, .3, .9); floorLamp(w, -37.4, 2.6); plantPot(w, -33.2, -2.6, 2.1, random); plantPot(w, -46.8, 5, 2.1, random) })
  })
}

// ---- terraces of the house ----
function buildTerraces(w, random) {
  const plateau = (x0, z0, x1, z1) => { w.both(() => w.box(LIME, x0, -.6, z0, x1, F - .005, z1, 'bt')); w.noCast(() => w.flat(PAVE, x0, z0, x1, z1, F)); w.farOnly(() => w.flat(PAVE, x0, z0, x1, z1, F)) }
  // Front terrace under the floating storey, with a planted edge.
  plateau(-5, -11.6, 27, -8); for (const x of [-1.4, 5, 11.4, 17.8, 24.2]) w.in(x, F, -11.1, 0, () => planterBox(w, 0, 0, 4.6, .8, .5, random)); w.solid(-4, -11.6, 26.6, -10.6, 0, 1.2, 'prop')
  w.in(0, F, 0, 0, () => { daySofa(w, 6, -9, 0, 3); daySofa(w, 12.4, -9, 0, 3); w.block(P.concrete(0x8c8880), 9.2, 0, -9.6, 1, .4, .8) })
  // Rear terrace over the private runway.
  const z1 = 26; plateau(-32, 9, 37, z1)
  w.in(-14, 0, z1 + .72, Math.PI, () => steps(w, -5, 5, 0, 2, { m: LIME }))
  south(w, -32, -19.4, z1 - .12, len => glassRail(w, 0, len, F, 0)); south(w, -8.6, 37, z1 - .12, len => glassRail(w, 0, len, F, 0)); west(w, -31.88, 9.2, z1, len => glassRail(w, 0, len, F, 0))
  for (const [a, b] of [[-32, -19.2], [-8.8, 37]]) w.solid(a, z1 - .2, b, z1, 0, 1.5, 'rail'); w.solid(-32, 9.2, -31.8, z1, 0, 1.5, 'rail')
  handrail(w, [-19.2, F, z1 - .1], [-19.2, 0, z1 + .8]); handrail(w, [-8.8, F, z1 - .1], [-8.8, 0, z1 + .8])
  w.in(0, F, 0, 0, () => {
    pergola(w, 1, 17.4, 11, 23.4, 2.7); table(w, 6, 20.4, 4.4, 1.2, .75, P.beam(0xa27850)); w.solid(3.8, 19.8, 8.2, 21, 0, .75, 'prop'); w.noCast(() => { for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = 4.2 + i * .9, z = 20.4 + s * .95; w.box(P.fabric(0xc9bfae), x - .24, .42, z - .24, x + .24, .48, z + .24, ''); w.box(P.fabric(0xc9bfae), x - .24, .48, z + (s > 0 ? .19 : -.24), x + .24, .9, z + (s > 0 ? .24 : -.19), 'b'); for (const [p, q] of [[-.21, -.21], [.18, .18]]) w.box(DARK, x + p, 0, z + q, x + p + .03, .42, z + q + .03, 'bt') } for (let i = 0; i < 9; i++) { const x = 1.6 + i * 1.1; w.lathe(lit(0xffd59a, 5), x, 20.4, [[.001, 2.36], [.05, 2.42], [.03, 2.52]], 6); w.glow(x, 2.43, 20.4, .7, WARM) } })
    firePit(w, 20, 19.6, .85); daySofa(w, 20, 22.4, 0, 4); daySofa(w, 17, 19.6, -Math.PI / 2, 3); daySofa(w, 23, 19.6, Math.PI / 2, 3)
    daySofa(w, -25.6, 16.4, 0, 3.4); daySofa(w, -28.6, 13.4, -Math.PI / 2, 3); w.block(P.concrete(0x8c8880), -25.6, 0, 13.6, 1.3, .36, .9)
    for (const x of [-29.6, -20.6, -6, 14, 27.4, 34.6]) w.in(x, 0, z1 - 1.1, 0, () => planterBox(w, 0, 0, 2.8, .9, .55, random)); for (const x of [-21.4, -6.6]) w.in(x, 0, 10.4, 0, () => planter(w, random, { s: 1, tall: 2.6, tub: P.concrete(0x55575a) }))
    for (const x of [-30.8, -24, -7.4, -.4, 12.6, 26, 33]) w.in(x, 0, z1 - .55, 0, () => bollardLight(w, { h: .5, pool: 3.4 })); for (const x of [-14, 1, 8, 15, 23]) lightPool(w, x, 11.6, 4.5, WARM, .03)
  })
}

// ---- forecourt with the fountain ----
function buildForecourt(plan, w, random) {
  const fx = -764, fz = 681, up = .012, dark = P.setts(0x7f7a72, { set: 'marks' }), pale = P.paving(0xd8d0c2, { set: 'marks' })
  // Stone carpet: rings round the fountain, axis to the door, bands along the edges.
  ringMark(w, fx, fz, 7.3, 1.2, up, pale, 48); ringMark(w, fx, fz, 13.4, .5, up, dark, 56); ringMark(w, fx, fz, 9.6, .3, up, dark, 48)
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); line(w, fx + c * 9.8, fz + s * 9.8, fx + c * 13.1, fz + s * 13.1, .22, up, dark) }
  for (const x of [fx - 6.4, fx + 6.4]) line(w, x, fz + 12, x, 698.6, .4, up, dark); for (const z of [658.6, 701.4]) line(w, -823.4, z, -744.6, z, .5, up, dark); for (const x of [-823.4, -744.6]) line(w, x, 659, x, 701, .5, up, dark)
  for (let i = 0; i < 6; i++) line(w, -818 + i * 6, 661, -818 + i * 6, 699, .16, up, dark)
  w.in(fx, 0, fz, 0, () => {
    const stone = P.ashlar(0xe2dacb), ring = r => w.ring(0, 0, 0, r, r, 32)
    // Clipped box ring, basin, two bowls.
    for (let i = 0; i < 4; i++) { const a0 = i * Math.PI / 2 + .2, m = P.leaf(0x4c6b34), arc = (r, y) => Array.from({ length: 9 }, (_, k) => { const a = -(a0 + k / 8 * (Math.PI / 2 - .4)); return [Math.cos(a) * r, y, Math.sin(a) * r] }); w.loft(m, [arc(6, 0), arc(6, .5), arc(5.45, .5), arc(5.45, 0)], { close: false }) }
    w.noCast(() => { w.cap(P.gravel(0xb9aa92), ring(5.4).map(p => [p[0], .03, p[2]])); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + .1; w.blob(P.flowers(i % 2 ? 0xe9dff0 : 0xb35a8c), Math.cos(a) * 5.05, .14, Math.sin(a) * 5.05, [.34, .24, .34], { seg: 7, rows: 4, jitter: .3, random }) } })
    w.lathe(stone, 0, 0, [[4.75, 0], [4.7, .1], [4.5, .16], [4.5, .46], [4.72, .54], [4.72, .62], [4.2, .62], [4.2, .3]], 32)
    w.noCast(() => w.cap(P.water(0x4fa3a8, { glow: .55 }), w.ring(0, .46, 0, 4.22, 4.22, 32)))
    w.lathe(stone, 0, 0, [[1.1, .3], [1.05, .7], [.6, .9], [.42, 1.3], [.5, 1.62], [1.3, 1.86], [1.85, 2.1], [1.9, 2.2], [1.7, 2.2], [1.6, 2.12]], 24); w.lathe(stone, 0, 0, [[.4, 2.1], [.26, 2.4], [.24, 2.8], [.4, 3], [.95, 3.22], [1, 3.3], [.86, 3.3], [.8, 3.24]], 20); w.lathe(stone, 0, 0, [[.2, 3.2], [.14, 3.5], [.2, 3.62], [.001, 3.8]], 12)
    w.noCast(() => { w.cap(P.water(0x5fb1b4, { glow: .4 }), w.ring(0, 2.15, 0, 1.68, 1.68, 24)); w.cap(P.water(0x5fb1b4, { glow: .4 }), w.ring(0, 3.27, 0, .84, .84, 18)); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; w.glow(Math.cos(a) * 3, .55, Math.sin(a) * 3, 1.5, 0xffd9a8) } })
    lightPool(w, 0, 0, 15, WARM, .02); w.post(0, 0, 5.9, 3.6, 'prop')
    // Lights set into the paving on the outer ring.
    for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * Math.PI * 2, x = Math.cos(a) * 13.4, z = Math.sin(a) * 13.4; w.noCast(() => w.cyl(lit(0xffdfae, 5), x, 0, .02, z, .12, .12, 8)); w.glow(x, .06, z, .9, WARM); lightPool(w, x, z, 4.6, WARM, .02) }
    const c = w.world(0, 0, 0); plan.fountains.push({ x: c.x, y: c.y, z: c.z, jets: [{ dx: 0, dy: 3.75, dz: 0, r: .5, h: 1.3, n: 110 }, ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return { dx: Math.cos(a) * 3.9, dy: .5, dz: Math.sin(a) * 3.9, a: a + Math.PI, r: 2, h: 1.5, n: 34 } })] })
  })
  // Lamps along the edges, clear of the driving line.
  const lamp = (x, z) => w.in(x, 0, z, 0, () => bollardLight(w, { h: .8, pool: 6 }))
  for (let x = -820; x < -747; x += 8.2) if (Math.abs(x + 784.5) > 7) lamp(x, 658.7)
  for (let z = 664; z < 700; z += 7) { lamp(-744.7, z); if (z < 683) lamp(-823.3, z) }
  for (const x of [-776, -752.6]) lamp(x, 700.6)
  // Glow of the house front and the garage on the paving.
  for (const x of [-774, -764, -754]) lightPool(w, x, 696, 11, WARM, .022, 7); lightPool(w, -808, 703.5, 15, 0xffe6c4, .022, 8); lightPool(w, -790, 700, 9, WARM, .022, 6); for (const x of [-814, -802, -790]) lightPool(w, x, 684, 12, 0xd9a868, .022, 9)
}

// ---- walls, gates and the end of the driveway ----
function buildGates(w, random, map, Y) {
  const z = 657.2, cope = P.ashlar(0xcfc7b8)
  const wall = (x0, x1, h = 1.25) => { w.both(() => w.box(STONE, x0, -1.6, z - .3, x1, h, z + .3, 'b')); w.box(cope, x0, h, z - .38, x1, h + .1, z + .38, ''); w.solid(x0, z - .3, x1, z + .3, -1.6, h + .1); south(w, x0, x1, z + .3, len => { for (let x = 3; x < len - 1; x += 8.2) wallWash(w, x, .5, 2.2, 1.3) }) }
  const pillar = (x, zz, h = 2.2, s = .9) => { w.both(() => w.block(STONE, x, -1.6, zz, s, h + 1.6, s)); w.block(cope, x, h, zz, s + .2, .14, s + .2, ''); w.noCast(() => { w.block(DARK, x, h + .14, zz, .34, .06, .34); w.block(lit(0xffd59a, 6), x, h + .2, zz, .28, .36, .28, 'bt'); w.block(DARK, x, h + .56, zz, .4, .06, .4, ''); w.glow(x, h + .4, zz, 2.6, WARM); lightPool(w, x, zz + 1.2, 5, WARM, .1) }); w.solid(x - s / 2, zz - s / 2, x + s / 2, zz + s / 2, -1.6, h + .6) }
  const g0 = -789.9, g1 = -779.9
  wall(-824, g0 - .6); wall(g1 + .6, -744); for (const x of [-824, -807, -762, -744]) pillar(x, z, 1.6, .8)
  for (const x of [g0, g1]) pillar(x, z, 3, 1.2)
  // Iron leaves, standing open into the forecourt.
  for (const x of [g0 + .35, g1 - .35]) {
    const bars = () => { w.box(IRON, 0, .15, -.03, 3.9, .22, .03, ''); w.box(IRON, 0, 1.2, -.03, 3.9, 1.26, .03, ''); w.box(IRON, 0, .15, -.035, .07, 2.3, .035, 'b'); w.box(IRON, 3.83, .15, -.035, 3.9, 2.05, .035, 'b'); for (let i = 1; i < 22; i++) { const a = i * .177, h = 2.3 - .3 * Math.sin(a / 3.9 * Math.PI * .5) + .1 * Math.sin(a * 1.6); w.box(IRON, a - .012, .2, -.012, a + .012, h, .012, 'b') } w.bar(IRON, [0, 2.28, 0], [3.9, 2.03, 0], .03, 5); w.frame([1, 0, 0], [0, 0, 1], [0, -1, 0], 1.95, .72, 0, 0, () => w.lathe(P.metal(0xc9a564), 0, 0, [[.3, -.02], [.34, 0], [.3, .02], [.26, 0], [.3, -.02]], 20)) }
    w.in(x, .06, z + .7, 0, () => w.frame([0, 0, 1], [0, 1, 0], [-1, 0, 0], 0, 0, 0, 0, bars)); w.solid(x - .06, z + .7, x + .06, z + 4.6, 0, 2.3, 'rail')
  }
  w.noCast(() => north(w, g0 - 3.4, g0 - .9, z - .32, () => { w.box(P.metal(0xc9a564), .5, .3, 0, 2.1, .78, .03, 'n'); w.pane(P.flat(0x2a2320), .55, .34, 2.05, .74, .035); put(w, 'gateNo', 1.05, .36, 1.5, .72, .04, { glow: 1.5 }) }))
  // Lights, stones and shrubs up the last bend of the driveway.
  const road = map.roadById.driveway, p = {}
  for (let s = road.length - 14, i = 0; s > road.length - 260; s -= 13, i++) for (const side of [-1, 1]) {
    map.roadPose(road, s, side * (road.halfWidth + 1.1), p); const y = map.heightAt(p.x, p.z) - Y
    if (map.nearestRoad(p.x, p.z, 30).dist < road.halfWidth + .9) continue
    if ((i + (side > 0)) % 2) w.in(p.x, y - .05, p.z, p.heading, () => bollardLight(w, { h: .75, pool: 3.4, y: .3 })); else if (i % 3 === 0) w.in(p.x + Math.cos(p.heading) * side * 1.4, y - .1, p.z + Math.sin(p.heading) * side * 1.4, random() * 6, () => { boulder(w, 0, 0, .5 + random() * .4, random); for (let k = 0; k < 3; k++) tuft(w, .7 + random() * .4, random() - .5, .7, random) })
  }
}

// ---- infinity pool ----
function buildPool(w, random) {
  const x0 = -713, x1 = -687, z0 = 694, z1 = 731, deck = P.deck(0xc3a27c), wx0 = -701, wx1 = -687.6, wz0 = 699, wz1 = 724
  const top = (a, b, c, d, m = deck) => { w.noCast(() => w.flat(m, a, b, c, d, F)); w.farOnly(() => w.flat(m, a, b, c, d, F)) }
  w.both(() => { w.box(LIME, x0, -1, z0, x1, F - .005, z1, 'bte'); w.box(LIME, wx1 + .6, -3, z0, x1 + .02, F - .3, z1, 'bw') })
  top(x0, z0, wx0 - .35, z1); top(wx0 - .35, z0, x1, wz0 - .35); top(wx0 - .35, wz1 + .35, x1, z1); w.box(LIME, wx1 + .6, F - .6, wz0 - .35, x1, F - .3, wz1 + .35, 'b')
  // Stone rim on three sides; on the east the water runs to the edge.
  const rim = P.ashlar(0xe6dece); w.box(rim, wx0 - .35, F - .2, wz0 - .35, wx0, F + .03, wz1 + .35, ''); w.box(rim, wx0, F - .2, wz0 - .35, wx1, F + .03, wz0, ''); w.box(rim, wx0, F - .2, wz1, wx1, F + .03, wz1 + .35, '')
  w.noCast(() => {
    // Water: pale over the steps, deep blue toward the edge, lit from below at night.
    const cols = [0, .14, .4, 1], sh = [1.15, .95, .72, .62], m = P.water(0x1f9fb4, { glow: 1.3 })
    for (let i = 0; i < 3; i++) { const a = wx0 + (wx1 - wx0) * cols[i], b = wx0 + (wx1 - wx0) * cols[i + 1]; w.flat(m, a, wz0, b, wz1, F - .03, { shade: [sh[i], sh[i + 1], sh[i + 1], sh[i]] }) }
    w.quad(m, [wx1, F - .5, wz1], [wx1, F - .5, wz0], [wx1, F - .03, wz0], [wx1, F - .03, wz1], { shade: .7 }); w.box(P.water(0x1f9fb4, { glow: .8 }), wx1 + .05, F - .5, wz0, wx1 + .6, F - .4, wz1, 'b')
    for (let i = 0; i < 6; i++) for (const x of [wx0 + .4, wx1 - .5]) w.glow(x, F - .02, wz0 + 2 + i * 4.2, 2.2, 0x6be4ee); for (let i = 0; i < 3; i++) lightPool(w, wx0 - 1, wz0 + 4 + i * 8, 6, 0x54c8d4, F + .03)
  })
  w.farOnly(() => w.flat(P.water(0x1f9fb4, { glow: 1.3 }), wx0, wz0, wx1, wz1, F, { shade: .75 }))
  w.solid(wx0 - .1, wz0 - .1, wx1 + .1, wz1 + .1, -1, F + .5, 'water')
  east(w, x1 - .12, z0, wz0 - .5, len => glassRail(w, 0, len, F, 0)); east(w, x1 - .12, wz1 + .5, z1, len => glassRail(w, 0, len, F, 0)); north(w, x0, x1, z0 + .12, len => glassRail(w, 0, len, F, 0)); w.solid(x0, z0, x1, z0 + .2, 0, 1.5, 'rail'); w.solid(x1 - .2, z0, x1, z1, 0, 1.5, 'rail')
  w.in(0, F, 0, 0, () => {
    for (let i = 0; i < 5; i++) { const z = 701.6 + i * 4.6; lounger(w, -704.4, z, -Math.PI / 2, i % 2 ? 0x4aa3a8 : 0xd98b52); lounger(w, -704.4, z + 1.5, -Math.PI / 2, i % 2 ? undefined : 0xe8e2d5); w.block(P.concrete(0x8c8880), -704.6, 0, z + .75, .4, .36, .4); w.in(-706.2, 0, z + .75, 0, () => { umbrella(w, 0xf0e9dc, 1.7, 2.75); w.post(0, 0, .1, 2.6) }) }
    w.block(P.ashlar(0xe2dacb), -694.4, 0, 695.6, 6, .42, 1.2); w.solid(-697.4, 695, -691.4, 696.2, 0, .5, 'prop'); firePit(w, -704, 697, .7)
    pergola(w, -700, 725.6, -690, 730.4, 2.6); daySofa(w, -695, 729.4, 0, 4.4); daySofa(w, -699, 727.6, -Math.PI / 2, 2.4); w.block(P.concrete(0x8c8880), -695, 0, 727.4, 1.5, .36, .8)
    for (const z of [702, 710, 718, 726]) w.in(-712.3, 0, z, 0, () => bollardLight(w, { h: .5, pool: 3 })); for (const [x, z] of [[-711.8, 695.2], [-688.6, 695.2], [-688.6, 730]]) w.in(x, 0, z, 0, () => planter(w, random, { s: 1, tall: 2.4, tub: P.concrete(0x55575a) }))
  })
  // Steps down to the garden.
  for (let i = 0; i < 2; i++) w.box(LIME, x0 - .72 + i * .36, -.1, 700, x0, .15 + i * .15, 706, 'be')
}

// ---- lawns, hedges, beds, trees ----
function buildGardens(w, random) {
  const box = (x0, z0, x1, z1, h) => hedge(w, x0, z0, x1, z1, h), cone = (x, z, h = 3) => w.in(x, 0, z, 0, () => { w.lathe(P.leaf(0x466633), 0, 0, [[.2, -.1], [h * .24, .15], [h * .22, h * .3], [h * .1, h * .75], [.02, h]], 10); w.post(0, 0, h * .2, h, 'prop') })
  // Formal garden between forecourt and helipad, with a path on the axis of the pad.
  box(-742.6, 660.5, -741.6, 672.5, .9); box(-742.6, 679.5, -741.6, 700.5, .9); box(-741.6, 660.5, -716, 661.5, .9); box(-741.6, 699.5, -716, 700.5, .7)
  w.noCast(() => { w.flat(P.paving(0xcfc6b6), -744, 674.4, -714, 677.6, .05); for (const z of [674.4, 677.6]) w.box(GRANITE, -744, -.1, z - .08, -714, .07, z + .08, '') })
  for (const [x0, z0] of [[-738, 664.4], [-727, 664.4], [-738, 680.6], [-727, 680.6]]) { box(x0, z0, x0 + 8, z0 + .5, .5); box(x0, z0 + 6.5, x0 + 8, z0 + 7, .5); box(x0, z0 + .5, x0 + .5, z0 + 6.5, .5); box(x0 + 7.5, z0 + .5, x0 + 8, z0 + 6.5, .5); cone(x0 + 4, z0 + 3.5, 3.2); w.noCast(() => { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; w.blob(P.flowers([0xe7dff2, 0xf2e6c8, 0xc06a94][i % 3]), x0 + 4 + Math.cos(a) * 2.1, .1, z0 + 3.5 + Math.sin(a) * 1.7, [.55, .3, .5], { seg: 7, rows: 4, jitter: .35, random }) } }) }
  for (const x of [-740, -730, -720]) for (const z of [673.6, 678.4]) w.in(x, .02, z, 0, () => bollardLight(w, { pool: 2.6 }))
  for (const [x, z, h] of [[-740.4, 690, 6], [-719, 693.6, 6.6], [-731, 694, 5.6], [-686, 690, 6], [-686.4, 663, 6.4], [-719, 662, 0]]) if (h) w.in(x, 0, z, random() * 6, () => { gardenTree(w, random, { h, r: h * .34 }); lightPool(w, 0, 0, 3, WARM, .06) })
  // North edge: low stone wall with the view.
  w.both(() => w.box(STONE, -743.4, -1.4, 657, -683, .75, 657.5, 'b')); w.box(P.ashlar(0xcfc7b8), -743.4, .75, 656.92, -683, .84, 657.58, ''); w.solid(-743.4, 657, -683, 657.5, -1.4, .84)
  box(-684.4, 658, -683.4, 693, .8)
  // Bed in front of the gallery and west wing.
  const strip = (x0, z0, x1, z1) => { w.box(GRANITE, x0, -.1, z0, x1, .16, z0 + .14, 'b'); w.noCast(() => w.flat(P.gravel(0x7a6750), x0, z0 + .14, x1, z1, .1)); const n = Math.round((x1 - x0) * (z1 - z0) / 1.5); for (let i = 0; i < n; i++) { const x = x0 + .4 + random() * (x1 - x0 - .8), z = z0 + .5 + random() * (z1 - z0 - .8), k = random(); if (k < .5) tuft(w, x, z, .6 + random() * .5, random, k < .25 ? 0xb0a672 : 0x7f9256, .08); else if (k < .85) w.noCast(() => w.blob(P.leaf(k < .7 ? 0x5a7a40 : 0x7d8f5a), x, .24, z, [.42, .34, .42], { seg: 7, rows: 4, jitter: .3, random })); else boulder(w, x, z, .3 + random() * .25, random) } }
  strip(-797, 703.2, -782.4, 709.2); strip(-782, 703, -772.4, 705.7); strip(-743, 701, -724, 702.2)
  for (const x of [-794, -789, -784.6]) w.in(x, .1, 707.6, 0, () => bollardLight(w, { h: .45, pool: 2.6 })); cone(-780.4, 704.2, 3.4); cone(-774, 704.2, 3.4)
  // Estate lane and the ground behind garage and terrace.
  box(-834.6, 686, -833.6, 757, 1.5); box(-822.2, 722.4, -821.2, 756, 1.1); box(-821.2, 755, -776, 756, 1.1); box(-757, 742, -684, 743, 1); box(-684.4, 732, -683.4, 742, 1)
  for (const z of [690, 702, 714, 726, 738, 750]) w.in(-822.6, .04, z, 0, () => bollardLight(w, { pool: 3.4 }))
  for (const [x, z, h] of [[-812, 730, 6.4], [-801, 742, 7], [-790, 731, 6], [-812, 747, 5.4]]) w.in(x, 0, z, random() * 6, () => { gardenTree(w, random, { h, r: h * .34 }); lightPool(w, 0, 0, 3, WARM, .06) })
  w.noCast(() => { w.flat(P.paving(0xcfc6b6), -769, 740.7, -759, 758, .05) })
}
