// Buildings and perimeter of Iron Ridge Air Base. Runway markings and the big hangars live in buildings/air-base.js.
import { AIR_BASE, TOWERS } from '../core/mapData.js'
import { seeded } from '../core/noise.js'
import { GLOW } from '../buildings/mesh.js'
import { P, DARK, STEEL, WHITE, lit, glassMat, put } from '../buildings/kit.js'
import { lightPool } from '../buildings/props.js'
import { townLettering } from '../buildings/town-garages.js'
import { townBuilding } from '../buildings/town-house.js'
import { floodMast } from './field.js'
import { fence, sheet } from './shapes.js'
import { tower } from './tower.js'

const WEST = -Math.PI / 2, NATION = [0x1d3a6e, 0xf4f1e8, 0xc89b3c]
const CONCRETE = P.concrete(0xa9aba3), NAVY = P.seam(0x1d3a6e), RED = P.flat(0xb9291f)
const FENCE = { west: -1683, east: -1467, north: -351, south: 411, gap: 5.6 }

/** The front and both back faces use the same cross-section as the vault. */
function shelter(w, { half, deep }) {
  const inside = half - .8, outside = half + .45, height = 6.7, outerHeight = height + .8
  const liner = P.concrete(0xb9bbb4, { glow: .22, mode: GLOW.interior })
  const arch = (u, outer) => {
    const a = (2 * u - 1) * Math.PI / 2
    return [Math.sign(a) * Math.abs(Math.sin(a)) ** .63 * (outer ? outside : inside),
      (outer ? outerHeight : height) * (Math.abs(a) === Math.PI / 2 ? 0 : Math.cos(a) ** .7)]
  }
  const front = -deep, back = deep - .5
  const vault = (outer, end) => (u, v) => [...arch(u, outer), front + (end - front) * v]
  const endWall = (outer, z) => (u, v) => { const [x, y] = arch(u, outer); return [x, y * v, z] }
  const lip = (u, v) => [...arch(u, v === 1), front]
  const uv = (u, v) => [v * deep * .4, u * half * .5]
  w.both(() => {
    sheet(w, CONCRETE, 24, 1, vault(true, deep), { uv, flip: true })
    sheet(w, CONCRETE, 24, 1, endWall(true, deep), { shade: .9 })
    sheet(w, CONCRETE, 24, 1, lip, { flip: true, shade: .92 })
  })
  w.noCast(() => {
    sheet(w, liner, 24, 1, vault(false, back), { uv, shade: .8 })
    sheet(w, liner, 24, 1, endWall(false, back), { flip: true, shade: .7 })
    const lamp = lit(0xfff1da, 6, GLOW.interior)
    for (const x of [-3, 3]) {
      w.box(STEEL, x - .14, 6.15, front + 2, x + .14, 6.63, back - 2, 't')
      w.box(lamp, x - .1, 6.1, front + 2.05, x + .1, 6.15, back - 2.05, 't')
      for (const z of [-7, 5]) w.glow(x, 6, z, 2.2, 0xffeccb)
    }
    lightPool(w, 0, -2, half, 0xffe2b8, .09, deep)
    w.box(P.flat(0x27507e), 4.8, 0, back - 2.4, 5.8, 1.2, back - .8)
  })
  w.solid(4.8, back - 2.4, 5.8, back - .8, 0, 1.2, 'prop')
  w.solid(-outside, back, outside, deep, 0, outerHeight)
  // Step the collision ceiling down toward the spring of each arch.
  const sectionY = (x, width, h) => h * Math.sqrt(Math.max(0, 1 - (x / width) ** (2 / .63))) ** .7
  const edges = [0, 3.8, 5.8, 6.5, 7, outside]
  for (const s of [-1, 1]) for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1], b = edges[i]
    w.solid(s * a, front, s * b, back, sectionY(b, inside, height), sectionY(a, outside, outerHeight), 'building', true)
  }
}

function baseTower(w, drop) {
  tower(w, drop)
  w.wall(1.1, -6.64, -1.1, -6.64, len => {
    w.both(() => w.box(STEEL, 0, 0, -.34, len, 2.29, .02, 'sb'))
    put(w, 'doorModern', .23, 0, len - .23, 2.1, .028, { glow: 1.3 })
    w.box(DARK, .24, 2.32, -.33, len - .24, 2.63, .3, 's')
    w.box(lit(0xffedcc, 6), .4, 2.3, .08, len - .4, 2.32, .25, 't')
    w.glow(len / 2, 2.24, .32, 1.4, 0xffe7c3)
  })
  w.solid(-1.1, -6.97, 1.1, -6.28, 2.29, 2.63, 'roof')
  lightPool(w, 0, -8, 3.1, 0xffdec2, .095, 2.6)
}

function commandBuilding(w, plan, { hx, hz }) {
  const top = townBuilding(w, seeded(12), { width: hz * 2, depth: hx * 2, floors: 3, style: 'modern', shop: false })
  w.wall(7, -.08, -7, -.08, len => {
    w.both(() => w.box(NAVY, 0, top + .05, -.09, len, top + .66, .04, 's'))
    w.in(len / 2, 0, 0, 0, () => townLettering(w, 'BASE COMMAND', top + .6, .045, .095))
  })
  w.in(-hz + 3, 0, -2.6, 0, () => {
    w.cyl(STEEL, 0, 0, 11, 0, .09, .05, 7); w.post(0, 0, .12, 11)
    plan.flags.push({ ...w.world(0, 10.8, 0), heading: 1.9, length: 3.2, r0: 1.9, colors: NATION })
  })
}

function guardHouse(w) {
  const stone = P.ashlar(0xb9b2a2), X = 1.8, Z = 1.6
  w.both(() => {
    w.box(stone, -X, -.3, -Z, X, 1, Z, 'bt')
    w.box(NAVY, -X - .25, 2.8, -Z - .25, X + .25, 3.1, Z + .25, '')
  })
  w.noCast(() => {
    const litRoom = P.flat(0xcab089, { glow: 1.2, mode: GLOW.interior })
    w.box(litRoom, -X + .5, 1, -Z + .5, X - .5, 2.35, Z - .5)
    for (const [a, b, c, d] of [[X, -Z, -X, -Z], [-X, Z, X, Z], [-X, -Z, -X, Z], [X, Z, X, -Z]]) w.wall(a, b, c, d, len => {
      w.pane(glassMat(0x86a9ad, .24), 0, 1, len, 2.8)
      w.box(DARK, .06, 1, -.065, .15, 2.8, .03, 'bt')
      w.box(DARK, len / 2 - .045, 1, -.065, len / 2 + .045, 2.8, .03, 'bt')
    })
    w.wall(-X, Z, X, Z, () => put(w, 'doorModern', .35, 0, 1.55, 2.1, .055))
    w.glow(0, 2.5, 0, 2, 0xffe2b0); lightPool(w, 0, 0, 5, 0xffd9a0, .09)
  })
  w.farOnly(() => w.box(P.flat(0x516d75), -X, 1, -Z, X, 2.8, Z, 'bt'))
  w.solid(-X, -Z, X, Z, 0, 3.1)
}

/** Local x runs along the fence, and positive z points into the base. */
function gateway(w, gap) {
  const stone = P.ashlar(0xb9b2a2)
  for (const s of [-1, 1]) {
    const x = s * (gap + .6)
    w.both(() => w.box(stone, x - .6, -.4, -.6, x + .6, 5.25, .6, 'bt'))
    w.solid(x - .6, -.6, x + .6, .6, 0, 5.25)
  }
  w.both(() => w.box(NAVY, -gap - 1.3, 5.25, -.62, gap + 1.3, 6.55, .62, ''))
  w.solid(-gap - 1.3, -.62, gap + 1.3, .62, 5.25, 6.55)
  w.noCast(() => {
    for (const [a, b, z] of [[gap, -gap, -.626], [-gap, gap, .626]]) w.wall(a, z, b, z, len => {
      w.in(len / 2, 0, 0, 0, () => townLettering(w, AIR_BASE.name, 6.24, 0, .09))
    })
    for (const x of [-3, 3]) {
      w.box(lit(0xfff0d4, 6), x - .5, 5.14, -.15, x + .5, 5.25, .15, 't')
      w.glow(x, 5, 0, 1.6, 0xffe8c4)
    }
    lightPool(w, 0, 0, 7, 0xffe2b8, .09, 7)
    w.in(-gap - .2, 0, 1.3, 0, () => {
      w.box(P.flat(0xe0ab20), -.2, 0, -.2, .2, 1.1, .2)
      for (let i = 0; i < 6; i++) w.bar(i % 2 ? WHITE : RED, [.05 + i * .06, 1 + i * .74, 0], [.11 + i * .06, 1.74 + i * .74, 0], .06, 5)
      w.solid(-.2, -.2, .46, .2, 0, 5.46, 'rail')
    })
  })
  w.in(gap + 2.6, 0, 3.4, 0, () => guardHouse(w))
}

function perimeter(w, plan, y) {
  const { west, east, north, south, gap } = FENCE, { gate, runway } = AIR_BASE
  const segment = (id, x0, z0, x1, z1, h, posts) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2
    w.at(plan.zone(`base-fence-${id}`, { x, z, near: 170, far: 0, shadow: false }), 0, y, 0, 0,
      () => fence(w, x0, z0, x1, z1, h, { step: 5, endPost: false, ...posts }))
  }
  const end = runway.x + runway.width / 2 + 28
  for (const [id, z] of [['north', north], ['south', south]]) {
    segment(`${id}-low`, west, z, end, z, .92, { startPost: false })
    segment(id, end, z, east, z, 2.5)
  }
  const rows = [north, north + 60, 30, south - 60, south]
  for (let i = 0; i < 4; i++) {
    segment(`west-${i}`, west, rows[i], west, rows[i + 1], i === 0 || i === 3 ? .92 : 1.6, { endPost: i === 3 })
  }
  segment('east-north', east, north, east, gate.z - gap - 1.2, 2.5)
  segment('east-south', east, south, east, gate.z + gap + 1.2, 2.5)
}

export function buildBaseSite(plan, w) {
  const { map } = plan, y = map.pads.base.y, apron = map.areas.find(area => area.id === 'base-apron').y
  const place = (id, x, z, heading, fn, opt = {}) => w.at(plan.zone(`base-${id}`, { x, z, near: 340, far: 3600, ...opt }), x, opt.y ?? y, z, heading, fn)
  const { shelters, command, gate } = AIR_BASE, cab = TOWERS.find(item => item.id === 'base')
  shelters.forEach((s, i) => place(`shelter-${i}`, s.x, s.z, WEST, () => shelter(w, s), { y: apron }))
  place('tower', cab.x, cab.z, WEST, () => baseTower(w, cab.drop), { near: 420, far: 5000 })
  place('command', command.x - command.hx, command.z, WEST, () => commandBuilding(w, plan, command))
  place('gate', FENCE.east, gate.z, Math.PI / 2, () => gateway(w, FENCE.gap), { near: 260, y: map.heightAt(FENCE.east, gate.z) })
  perimeter(w, plan, y)
  for (const z of [-162, -57, 43, 169, 229, 296]) {
    const x = -1518.6
    place(`mast-${z}`, x, z, WEST, () => floodMast(w, { h: 17, dz: -24, pool: 30, y: .09 }), { y: map.heightAt(x, z), near: 520, shadow: false })
  }
}
