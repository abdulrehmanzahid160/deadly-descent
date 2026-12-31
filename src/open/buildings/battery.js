// Anti-missile batteries: a small paved yard with launchers and a radar, one for every place that is worth defending.
import { BATTERIES } from '../core/mapData.js'
import { P, lit, paint } from './kit.js'
import { drawArea, line } from './slabs.js'

export const LAUNCHER_MUZZLE = { x: 1.16, y: 5.68, z: .55 } // From the centre of the platform, facing east.

/** Four launch tubes on a turntable, raised towards the east. */
export function launcher(w) {
  const green = P.metal(0x4d5a4a), dark = P.metal(0x2a302b), sand = P.metal(0x8b8d76)
  w.both(() => {
    w.box(dark, -1.5, 0, -2.6, 1.5, .5, 2.6); for (const s of [-1, 1]) for (const z of [-2.2, 2.2]) w.box(dark, s * 1.5 - (s < 0 ? .9 : 0), 0, z - .25, s * 1.5 + (s < 0 ? 0 : .9), .22, z + .25)
    w.cyl(green, 0, .5, 1, 0, 1.15, 1.15, 18); w.box(green, -1.05, 1, .3, 1.05, 2.1, 1.5)
    for (const [x, y] of [[-.55, 0], [.55, 0], [-.55, .98], [.55, .98]]) { w.bar(sand, [x, 1.5 + y, 1.7 + y * .5], [x, 5.6 + y, -1.1 + y * .5], .44, 12); w.bar(dark, [x, 5.55 + y, -1.07 + y * .5], [x, 5.68 + y, -1.16 + y * .5], .47, 12) }
  })
  w.solid(-1.6, -2.7, 1.6, 2.7, 0, 4.5, 'prop')
  w.solid(-1, -1.5, 1, .75, 4.5, 7.1, 'prop')
  for (const s of [-1, 1]) for (const z of [-2.2, 2.2]) w.solid(s * 1.95 - .45, z - .25, s * 1.95 + .45, z + .25, 0, .22, 'prop')
}

/** A flat panel radar on a trailer, looking east. */
function radar(w) {
  const green = P.metal(0x4d5a4a), dark = P.metal(0x2a302b), face = P.flat(0x9aa38d, { rough: .7 })
  w.both(() => { w.box(dark, -1.2, .35, -1.9, 1.2, .6, 1.9); w.box(green, -1.1, .6, .2, 1.1, 2, 1.8); for (const s of [-1, 1]) for (const z of [-1.2, 1.2]) w.box(dark, s * 1.1 - .18, 0, z - .42, s * 1.1 + .18, .84, z + .42) })
  w.in(0, 2, -.7, 0, () => { w.both(() => w.box(green, -1.6, 0, 0, 1.6, 2.5, .3)); w.noCast(() => { w.box(face, -1.45, .14, -.04, 1.45, 2.36, .02, 'n'); w.box(lit(0xff4a38, 6), -.06, 2.52, .1, .06, 2.62, .2) }) }, .3)
  w.glow(0, 4.6, -.4, 1.4, 0xff4a38, { blink: 1 }); w.solid(-1.6, -1.9, 1.6, 1.9, 0, 4.4, 'prop')
}

export function buildBatteries(plan, w) {
  for (const { id, x, z, hx, hz, more } of BATTERIES) {
    for (const [i, point] of more.entries()) {
      const name = `battery-${id}-${i + 2}`, area = plan.map.areas.find(item => item.id === name)
      const zone = plan.zone(name, { ...point, near: 320, far: 2200 }), yellow = paint(0xe5b526)
      w.at(zone, point.x, area.y, point.z, Math.PI / 2, () => launcher(w))
      w.at(zone, 0, 0, 0, 0, () => {
        drawArea(w, area, [], { vary: .3 })
        const { x, z } = point, y = area.y + .013
        for (const s of [-1, 1]) line(w, x - 3.5, z + s * 2.9, x + 3.5, z + s * 2.9, .16, y, yellow)
      })
    }
    if (id === 'capital') continue // It stands in the silo yard and is drawn with it.
    const area = plan.map.areas.find(item => item.id === `battery-${id}`), zone = plan.zone(`battery-${id}`, { x, z, near: 320, far: 2200 })
    w.at(zone, 0, 0, 0, 0, () => { drawArea(w, area, [], { vary: .3 }); const y = area.y + .013, yellow = paint(0xe5b526); for (const s of [-1, 1]) { line(w, x - hx + .5, z + s * (hz - .5), x + hx - .5, z + s * (hz - .5), .16, y, yellow); line(w, x + s * (hx - .5), z - hz + .5, x + s * (hx - .5), z + hz - .5, .16, y, yellow) } })
    for (const s of [-1, 1]) w.at(zone, x + 1.6, area.y, z + s * 4.3, Math.PI / 2, () => launcher(w)); w.at(zone, x - 3.6, area.y, z, Math.PI / 2, () => radar(w))
  }
}
