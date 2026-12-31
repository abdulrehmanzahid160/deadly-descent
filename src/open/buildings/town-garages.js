import { CITY_GARAGES } from '../core/mapData.js'
import { DARK, P, WARM, glassMat, lit, paint } from './kit.js'
import { GLOW } from './mesh.js'
import { lightPool } from './props.js'
import { line, ringMark } from './slabs.js'

const GLYPHS = {
  A: ['01110', '11011', '11011', '11111', '11011'],
  B: ['11110', '11011', '11110', '11011', '11110'],
  C: ['01111', '11000', '11000', '11000', '01111'],
  D: ['11110', '11011', '11011', '11011', '11110'],
  E: ['11111', '11000', '11110', '11000', '11111'],
  F: ['11111', '11000', '11110', '11000', '11000'],
  G: ['01111', '11000', '11011', '11011', '01111'],
  H: ['11011', '11011', '11111', '11011', '11011'],
  I: ['11', '11', '11', '11', '11'],
  J: ['00111', '00011', '00011', '11011', '01110'],
  K: ['11011', '11110', '11100', '11110', '11011'],
  L: ['11000', '11000', '11000', '11000', '11111'],
  M: ['1100011', '1110111', '1111111', '1101011', '1100011'],
  N: ['110011', '111011', '111111', '110111', '110011'],
  O: ['01110', '11011', '11011', '11011', '01110'],
  P: ['11110', '11011', '11110', '11000', '11000'],
  Q: ['01110', '11011', '11011', '11111', '01111'],
  R: ['11110', '11011', '11110', '11011', '11011'],
  S: ['01111', '11000', '01110', '00011', '11110'],
  T: ['111111', '001100', '001100', '001100', '001100'],
  U: ['11011', '11011', '11011', '11011', '01110'],
  V: ['11011', '11011', '11011', '01110', '00100'],
  W: ['1100011', '1101011', '1111111', '1110111', '1100011'],
  X: ['11011', '01110', '00100', '01110', '11011'],
  Y: ['110011', '110011', '011110', '001100', '001100'],
  Z: ['11111', '00011', '01110', '11000', '11111'],
}

export function townLettering(w, name, y, z, step = .1) {
  const cells = [...name.toUpperCase()].map(c => GLYPHS[c] ?? ['000'])
  const m = lit(0xffdfb2, 2)
  let x = -(cells.reduce((total, rows) => total + rows[0].length + 2, -2)) * step / 2
  for (const rows of cells) {
    rows.forEach((row, i) => {
      for (const match of row.matchAll(/1+/g)) {
        const left = x + match.index * step, top = y - i * step
        w.pane(m, left, top - step, left + match[0].length * step, top, z)
      }
    })
    x += (rows[0].length + 2) * step
  }
}

/** One hall with three open bays. look: { wall, side, trim, band } materials and the half width of the posts. */
export function garageHall(w, zone, { id, name, x, z, hx, hz, height, opensToward }, y, look = {}) {
  w.at(zone, x, y, z, opensToward, () => {
    const eaves = height - .73, thick = look.post || .085, tag = `city-garage-${id}`
    const timber = look.wall || P.boards(0x946a47), sheet = look.side || P.metal(0x323b40), trim = look.trim || DARK, roof = P.concrete(0x51595b)
    const glass = glassMat(0x7695a3, .48), tube = lit(0xffd8a0, 7, GLOW.interior)
    const block = (m, x0, z0, x1, z1, y0, y1) => {
      w.both(() => w.box(m, x0, y0, z0, x1, y1, z1))
      w.solid(x0, z0, x1, z1, y0, y1, tag)
    }
    block(timber, -hx + .22, hz - .24, hx - .22, hz, -.05, eaves)
    w.both(() => {
      w.box(look.band || trim, -hx, eaves, -hz, hx, height, hz, 'tb')
      w.flat(roof, -hx, -hz, hx, hz, height)
      w.quad(timber, [-hx, eaves, hz], [-hx, eaves, -hz], [hx, eaves, -hz], [hx, eaves, hz])
    })
    w.solid(-hx, -hz, hx, hz, eaves, height, tag, true)
    for (const post of [-2.6, 2.6]) block(trim, post - thick, -hz, post + thick, -hz + thick * 2.35, 0, eaves)
    for (const side of [-1, 1]) {
      const edge = side * hx, inner = edge - side * .22
      const x0 = Math.min(edge, inner), x1 = Math.max(edge, inner)
      w.box(sheet, x0, -.05, -hz, x1, 2.18, hz, 'b')
      w.box(sheet, x0, 3.12, -hz, x1, eaves, hz, 't')
      w.farOnly(() => w.box(sheet, x0, -.05, -hz, x1, eaves, hz, 'bt'))
      w.solid(x0, -hz, x1, hz, -.05, eaves, tag)
      const reveal = .56, pitch = (2 * hz - 2 * reveal) / 4
      w.box(sheet, x0, 2.18, -hz, x1, 3.12, -hz + reveal, 'bt')
      w.box(sheet, x0, 2.18, hz - reveal, x1, 3.12, hz, 'bt')
      for (let i = 0; i < 4; i++) {
        const start = -hz + reveal + i * pitch, end = start + (i ? .09 : 0), z1 = start + pitch
        if (i) w.box(sheet, x0, 2.18, start, x1, 3.12, end, 'bt')
        w.wall(edge, side > 0 ? z1 : end, edge, side > 0 ? end : z1,
          length => w.pane(glass, 0, 2.18, length, 3.12))
        w.wall(inner, side > 0 ? end : z1, inner, side > 0 ? z1 : end,
          length => w.pane(glass, 0, 2.18, length, 3.12))
      }
    }
    w.noCast(() => {
      w.wall(hx, -hz - .005, -hx, -hz - .005, length => w.in(length / 2, 0, 0, 0, () => townLettering(w, name, height - .11, 0)))
      for (const bay of [-5.2, 0, 5.2]) {
        for (const row of [-2.5, 1.1]) {
          w.box(tube, bay - 1.55, eaves - .04, row - .05, bay + 1.55, eaves - .015, row + .05, 'nsewt')
          lightPool(w, bay, row, 2.2, WARM, .05, 1.65)
        }
        w.box(DARK, bay - 1.65, 1.02, hz - .32, bay + 1.65, 2.65, hz - .24, 's')
        w.box(timber, bay - 1.65, .98, hz - .39, bay + 1.65, 1.04, hz - .24, 's')
        w.solid(bay - 1.65, hz - .39, bay + 1.65, hz - .24, .98, 2.65, tag)
        for (let i = 0; i < 9; i++) {
          const tool = bay - 1.4 + .35 * i, top = 2.05 + .23 * (i % 3)
          w.box(i % 3 ? P.metal(0xa5a9a7) : P.flat(0xca6944), tool, top - .36, hz - .36, tool + .07, top, hz - .32)
          w.box(P.metal(0xa5a9a7), tool - .034, top - .08, hz - .38, tool + .105, top, hz - .32)
        }
        for (const side of [-1, 1]) line(w, bay + side * 1.9, -3.9, bay + side * 1.9, 3.9, .08, .045, paint(0xd8c8a8))
      }
    })
  })
}

export function buildTownGarages(plan, w) {
  const { map } = plan
  const zone = plan.zone('town-garages', { x: 500, z: 250, near: 72, far: 4500 })
  for (const garage of CITY_GARAGES) {
    const { id, helipad } = garage
    const { y } = map.areas.find(area => area.id === `city-garage-${id}`)
    garageHall(w, zone, garage, y)
    w.at(zone, helipad.x, y, helipad.z, helipad.heading, () => {
      const { r } = helipad, white = P.flat(0xf6f2e2), amber = P.flat(0xf3bf50), edge = lit(0x92ffc4, 5)
      w.both(() => {
        ringMark(w, 0, 0, r - .65, .4, .045, amber, 32)
        line(w, -1.55, -2.5, -1.55, 2.5, .64, .045, white)
        line(w, 1.55, -2.5, 1.55, 2.5, .64, .045, white)
        line(w, -1.23, 0, 1.23, 0, .64, .045, white)
      })
      w.noCast(() => {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6, px = r * Math.cos(a), pz = r * Math.sin(a)
          w.flat(edge, px - .11, pz - .11, px + .11, pz + .11, .003)
          w.glow(px, .04, pz, .72, 0x73ffac)
        }
      })
    })
  }
}
