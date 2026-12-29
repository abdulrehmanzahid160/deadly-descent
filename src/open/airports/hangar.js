// Open arched hangar. Object frame: centred on its footprint, the open side is -z. Half width 22 across the opening, half depth 24.
import { P, DARK, STEEL, WARM, lit, glassMat, put, paint } from '../buildings/kit.js'
import { GLOW } from '../buildings/mesh.js'
import { lightPool } from '../buildings/props.js'
import { inside } from '../buildings/luxury.js'
import { sheet, letters } from './shapes.js'
import { show } from './pictures.js'
import { engine, lightAircraft } from './aircraft.js'
import { tug } from './vehicles.js'

const W = 21.6, D = 23.6, EAVE = 7.6, CROWN = 13.2, R = (W * W + (CROWN - EAVE) ** 2) / (2 * (CROWN - EAVE)), DOOR = 17.2, HEAD = EAVE
const arch = x => CROWN - R + Math.sqrt(R * R - x * x)

export function hangar(w, number) {
  const cladding = P.corrugated(0xc3cbcf), blue = P.seam(0x2b4a63), liner = P.corrugated(0xe6e9e8, { glow: .5, mode: GLOW.interior }), steel = inside(P.flat, 0x6b777e, .22), sky = P.flat(0xc4d4d8, { glow: 1.3, mode: GLOW.interior }), glassPane = P.flat(0x55707b, { rough: .25, glow: 3, mode: GLOW.night })
  const vault = (out, z0, z1) => (u, v) => { const x = (u * 2 - 1) * (W + out * .6); return [x, arch(Math.min(W, Math.abs(x))) + out, z0 + (z1 - z0) * v] }
  // Shell: outer roof, lining, walls.
  sheet(w, P.seam(0xaab4b9), 24, 1, vault(.3, -24, 24), { flip: true, uv: (u, v) => [v * 20, u * 19] }); w.farOnly(() => sheet(w, P.flat(0x96a1a6), 8, 1, vault(.3, -24, 24), { flip: true }))
  w.noCast(() => {
    sheet(w, liner, 24, 1, vault(0, -24, D), { shade: .8, uv: (u, v) => [v * 20, u * 19] })
    // Rooflight strips.
    for (const c of [-9, 0, 9]) sheet(w, sky, 2, 1, (u, v) => { const x = c - .8 + u * 1.6; return [x, arch(x) - .03, -21 + v * 42] })
    for (const z of [-24, 24]) sheet(w, P.flat(0xe5e9ea), 24, 1, (u, v) => { const p = vault(v * .3, z, z)(u, 0); return p }, { flip: z < 0 })
  })
  for (const s of [-1, 1]) {
    const x = s * W, a = s > 0 ? D : -D, b = -a
    w.wall(x, a, x, b, len => {
      w.both(() => w.pane(cladding, 0, 1.1, len, EAVE + .2)); w.box(P.concrete(0xb9b9b4), 0, -.3, 0, len, 1.1, .12, 'nb')
      w.noCast(() => { w.box(P.flat(0x2b4a63), 0, 1.1, 0, len, 1.25, .08, 'nb'); w.pane(sky, 1.5, 5.3, len - 1.5, 6.5, .04); for (let i = 0; i <= 15; i++) { const p = 1.5 + i * (len - 3) / 15; w.box(STEEL, p - .04, 5.25, .04, p + .04, 6.55, .1, 'n') } })
    })
    w.noCast(() => w.wall(x - s * .3, b, x - s * .3, a, len => { w.pane(inside(P.concrete, 0xc4c5c0, .25), 0, 0, len, 1.2, 0, { shade: .62 }); w.pane(liner, 0, 1.2, len, 5.2, 0, { shade: .8 }); w.pane(sky, 0, 5.2, len, 6.6, 0); w.pane(liner, 0, 6.6, len, EAVE + .1, 0, { shade: .75 }) }))
    w.solid(x - .35, -D, x + .2, D, 0, EAVE)
  }
  // Back wall with the arched top, inside and out.
  const gable = (z, m, flip, y0, shade = 1) => sheet(w, m, 24, 1, (u, v) => { const x = (u * 2 - 1) * W; return [x, y0 + (arch(x) - y0) * v, z] }, { flip, shade })
  w.both(() => gable(D, cladding, false, 0)); w.noCast(() => gable(D - .3, liner, true, 0, .82)); w.solid(-W, D - .3, W, D + .2, 0, CROWN - 1)
  // Front: header with glazing up to the arch, stacked sliding doors at both sides.
  w.noCast(() => {
    sheet(w, glassMat(0x9dbac2, .26), 24, 1, (u, v) => { const x = (u * 2 - 1) * 17.6; return [x, HEAD + .9 + Math.max(0, arch(x) - HEAD - .9) * v, -D] })
    for (let i = -8; i <= 8; i++) { const x = i * 2.2; w.box(steel, x - .06, HEAD + .9, -D - .12, x + .06, Math.max(HEAD + .95, arch(x)), -D + .2, 'bt') }
    for (const [y, half] of [[10.2, 14.6], [11.7, 10]]) w.box(steel, -half, y - .05, -D - .09, half, y + .05, -D + .12, 'ew')
  })
  // The header is cut off where the arch comes down.
  for (const [z, flip] of [[-D - .2, true], [-D + .4, false]]) sheet(w, blue, 24, 1, (u, v) => { const x = (u * 2 - 1) * W; return [x, HEAD + (Math.min(HEAD + .95, arch(x) + .1) - HEAD) * v, z] }, { flip })
  w.quad(blue, [-W, HEAD, -D - .2], [W, HEAD, -D - .2], [W, HEAD, -D + .4], [-W, HEAD, -D + .4], { shade: .7 }); w.noCast(() => w.flat(blue, -18, -D - .2, 18, -D + .4, HEAD + .95))
  w.noCast(() => w.wall(8, -D - .2, -8, -D - .2, len => letters(w, 'VALLEY AERO', len / 2, HEAD + .17, .62, { front: lit(0xf6f8f8, 2.6), side: P.flat(0xc9ced1), depth: .1, back: false })))
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const a = s < 0 ? -W + k * .12 : DOOR - k * .12 + .24, b = a + W - DOOR - .24, z = -D - .1 + k * .28
      w.box(blue, a, .08, z, b, HEAD, z + .2, 'b'); w.noCast(() => w.box(glassPane, a + .7, 5.3, z - .02, b - .7, 6.5, z + .22, 'ewtb'))
    }
    w.noCast(() => { w.box(P.flat(0xe0b324), s * DOOR - .1, .1, -D - .16, s * DOOR + .1, HEAD, -D + .7, 'nb'); for (let i = 0; i < 8; i++) w.box(DARK, s * DOOR - .11, .3 + i, -D - .17, s * DOOR + .11, .8 + i, -D + .71, '') })
    w.solid(s < 0 ? -W : DOOR, -D - .2, s < 0 ? -DOOR : W, -D + .7, 0, HEAD)
    for (const x of [6, 14]) w.noCast(() => { w.box(DARK, s * x - .25, HEAD + .5, -D - .7, s * x + .25, HEAD + .62, -D - .2, ''); w.box(lit(0xfff1d8, 7), s * x - .2, HEAD + .48, -D - .66, s * x + .2, HEAD + .5, -D - .3, 'nsewt'); w.glow(s * x, HEAD + .45, -D - .5, 2.2, WARM) })
  }
  w.noCast(() => { w.wall(-DOOR - .5, -D - .13, -W + .6, -D - .13, len => show(w, `hall${number}`, len / 2 - 1.2, 2, len / 2 + 1.2, 5, 0, { glow: .8 })); w.wall(W - .6, -D - .13, DOOR + .5, -D - .13, len => show(w, `hall${number}`, len / 2 - 1.2, 2, len / 2 + 1.2, 5, 0, { glow: .8 })) })
  w.solid(-W, -D - .2, W, -D + .5, HEAD - .1, CROWN - 1)
  for (const [x0, x1] of [[-W, -13], [-13, -5], [-5, 5], [5, 13], [13, W]]) { const x = Math.min(Math.abs(x0), Math.abs(x1)); w.solid(x0, -24, x1, 24, EAVE + .4, arch(x0 * x1 < 0 ? 0 : x) + .3, 'building', x1 - x0 > 9 || x < 6) }

  // Arched frames, purlins and lamps.
  w.noCast(() => {
    for (let i = 0; i < 8; i++) {
      const z = -21 + i * 6, d = .55
      for (const o of [-.14, .14]) sheet(w, steel, 16, 1, (u, v) => { const x = (u * 2 - 1) * (W - .35); return [x, arch(x) - v * d, z + o] }, { flip: o > 0, shade: .8 })
      sheet(w, steel, 16, 1, (u, v) => { const x = (u * 2 - 1) * (W - .35); return [x, arch(x) - d, z - .2 + v * .4] }, { shade: .9 })
      for (const s of [-1, 1]) w.box(steel, s * (W - .55) - .22, 0, z - .16, s * (W - .55) + .22, EAVE, z + .16, 'bt')
      if (i < 7) for (const x of [-15, -9, 9, 15]) w.bar(steel, [x, arch(x) - .3, z], [x, arch(x) - .3, z + 6], .05, 4)
      if (i % 2) for (const x of [-12, 0, 12]) { const y = arch(x) - 1.5; w.bar(DARK, [x, y + .2, z], [x, arch(x) - .5, z], .015, 4); w.box(DARK, x - .7, y + .04, z - .18, x + .7, y + .18, z + .18, 'b'); w.box(lit(0xfff3df, 7, GLOW.interior), x - .66, y, z - .14, x + .66, y + .04, z + .14, 't'); w.glow(x, y - .05, z, 2.4, 0xffe2b8); lightPool(w, x, z, 7.5, 0xffdcae, .06) }
    }
    // Floor paint: sealed concrete, centre line, marked work bays.
    w.flat(P.concrete(0xd2d5d4, { rough: .5, glow: .22, mode: GLOW.interior }), -W, -24, W, D, .03, { shade: .74 })
    const yellow = paint(0xe5b526), red = paint(0xb93a30), y = .045
    w.flat(yellow, -.12, -24, .12, 12, y); w.flat(yellow, -3, 11.8, 3, 12.04, y); for (const s of [-1, 1]) { w.flat(red, s * 16.6 - .07, -20, s * 16.6 + .07, 18.4, y); w.flat(red, Math.min(s * 16.6, 0), 18.4, Math.max(s * 16.6, 0), 18.54, y) }
    for (let x = -DOOR; x < DOOR; x += 1.6) w.quad(yellow, [x, y, -23], [x + .8, y, -23], [x + 1.4, y, -23.7], [x + .6, y, -23.7])
    // Threshold up to the apron slab.
    w.flat(P.concrete(0xb9b8b2), -W, -30.05, W, -24, .035); lightPool(w, 0, -29, 16, 0xffe6c4, .1, 9)
  })
  workshop(w, number)
}

/** What lines the walls: racks, benches, tools, an engine on its stand. The middle stays free for vehicles. */
function workshop(w, number) {
  const bench = inside(P.beam, 0xb08a5c, .25), red = inside(P.flat, 0xa3261d, .25), grey = inside(P.flat, 0x8c979d, .2), mirror = number === 1 ? 1 : -1
  w.wall(W - 1, D - .34, -W + 1, D - .34, len => {
    for (let i = 0; i < 4; i++) { const s = 1 + i * 5; w.box(P.flat(0x2f5583, { glow: .15, mode: GLOW.interior }), s - .05, 0, 0, s, 3.4, 1, ''); w.noCast(() => show(w, 'shelf', s, .05, s + 4.8, 3.3, .7, { glow: .3, mode: GLOW.interior })); for (let k = 0; k < 4; k++) w.box(P.flat(0xc9702a, { glow: .15, mode: GLOW.interior }), s, .55 + k * .81, .68, s + 4.9, .63 + k * .81, 1, 'n') }
    w.solid(1, 0, 21, 1, 0, 3.4, 'prop')
    w.noCast(() => { put(w, 'pegboard', 23, 1.25, 29, 3.4, .06, { glow: .3, mode: GLOW.interior }); put(w, 'pegboard', 29.2, 1.25, 35.2, 3.4, .06, { glow: .3, mode: GLOW.interior }); w.box(lit(0xfff3df, 5, GLOW.interior), 23.4, 3.5, .1, 34.8, 3.58, .3, '') })
    w.box(bench, 22.8, .9, 0, 35.4, 1, .85, ''); w.noCast(() => { for (let i = 0; i < 3; i++) put(w, 'cabinet', 23 + i * 4.1, .04, 27 + i * 4.1, .9, .78, { glow: .2, mode: GLOW.interior }) }); w.box(red, 22.9, 0, 0, 35.3, .9, .77, 'nb')
    w.block(grey, 25, 1, .4, .3, .3, .3); w.block(DARK, 30, 1, .45, .7, .25, .4); w.block(red, 33.4, 1, .4, .5, .28, .3); w.solid(22.8, 0, 35.4, .85, 0, 1.2, 'prop')
    w.noCast(() => show(w, `hall${number}`, len - 3.4, 3.8, len - 1, 6.8, .05))
  })
  if (number === 1) w.in(-8.6, .03, 12.5, 0, () => lightAircraft(w, { colour: 0xd9921e })); else w.in(9, .03, 13.5, .2, () => tug(w))
  const place = (x, z, yaw, fn) => w.in(x * mirror, 0, z, yaw * mirror, fn)
  // Turbofan on a stand.
  place(18.9, 11, 0, () => { engine(w, 0, 1.75, -2.2, inside(P.flat, 0xdfe2e2, .2)); for (const z of [-1.2, 1]) { w.box(red, -1, .18, z - .08, 1, .32, z + .08, ''); for (const s of [-1, 1]) w.bar(red, [s * .9, .25, z], [s * .55, 1, z], .06, 6) } for (const s of [-1, 1]) w.box(red, s * .9 - .07, .12, -1.6, s * .9 + .07, .26, 1.4, ''); w.solid(-1.2, -2.3, 1.2, 2.2, 0, 2.9, 'prop') })
  // Work platform with steps.
  place(-19, 8, 0, () => { const b = inside(P.flat, 0xd9a11f, .25); w.box(STEEL, -1.1, 2, -1.4, 1.1, 2.08, 1, ''); for (const x of [-1.05, 1.05]) for (const z of [-1.35, .95]) w.bar(b, [x, .1, z], [x, 3, z], .035, 5); w.noCast(() => { for (const y of [2.5, 3]) { w.bar(b, [-1.05, y, -1.35], [1.05, y, -1.35], .03, 5); for (const x of [-1.05, 1.05]) w.bar(b, [x, y, -1.35], [x, y, .95], .03, 5) } for (let i = 1; i < 9; i++) w.box(STEEL, -.5, 2 - i * .23, .95 + i * .22, .5, 2.03 - i * .23, 1.2 + i * .22, '') ; for (const x of [-.52, .52]) w.bar(b, [x, 2, 1], [x, .1, 2.95], .035, 5) }); w.solid(-1.1, -1.4, 1.1, 3, 0, 3, 'prop') })
  // Tool chests, drums and cylinders along the sides.
  for (const [x, z] of [[-19.9, -6], [-19.9, -8], [19.9, -4]]) place(x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, () => { w.box(red, -.75, .12, -.35, .75, 1.15, .35, ''); w.noCast(() => w.wall(.75, -.36, -.75, -.36, k => put(w, 'cabinet', 0, .14, k, 1.13, 0, { glow: .2, mode: GLOW.interior, crop: [.25, 0, .75, 1] }))); w.box(DARK, -.78, 1.15, -.38, .78, 1.2, .38, ''); w.solid(-.8, -.4, .8, .4, 0, 1.3, 'prop') })
  for (let i = 0; i < 5; i++) { const x = (19.4 + (i % 2) * .75) * mirror, z = -10 - i * .68; w.cyl(P.flat([0x2c5b8c, 0x2c5b8c, 0xa3261d, 0x3a4246, 0x2c5b8c][i], { rough: .8, glow: .15, mode: GLOW.interior }), x, 0, .9, z, .3, .3, 12); w.post(x, z, .3, .9, 'prop') }
  for (const s of [-1, 1]) for (const z of [-15, 3, 15]) { w.cyl(P.flat(0xb3201a, { rough: .5 }), s * (W - 1), .5, 1.05, z + .8, .09, .08, 8) }
}
