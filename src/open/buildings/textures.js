// Tiling surface textures, computed per pixel once at start (no image files). They become two texture arrays, so every
// building surface in the world shares one material:
//   colour: rgb + roughness       surface: normal x, normal y, "keep own colour" mask, metalness (window glass on FAR layers)
import { seeded } from '../core/noise.js'

export const LAYERS = ['flat', 'plaster', 'rubble', 'ashlar', 'boards', 'beam', 'tiles', 'seam', 'slate', 'concrete', 'paving', 'asphalt', 'setts', 'deck', 'grass', 'leaf', 'corrugated', 'louvre', 'farShutter', 'farPlain', 'farModern', 'brick', 'awning', 'gravel', 'flowers', 'metal', 'water', 'fabric']
export const L = Object.fromEntries(LAYERS.map((name, i) => [name, i]))
const N = 512, M = N - 1

/** Value noise that wraps: three octave sets at coarse, medium and fine scale, 0..1. */
function noiseField(random, base, octaves) {
  const out = new Float32Array(N * N)
  let amp = 1, total = 0
  for (let o = 0; o < octaves; o++) {
    const f = base << o; if (f > N) break
    const g = new Float32Array(f * f).map(() => random()), step = N / f
    const wx = new Float32Array(N), i0 = new Int32Array(N), i1 = new Int32Array(N)
    for (let x = 0; x < N; x++) { const p = x / step, i = Math.floor(p), t = p - i; wx[x] = t * t * (3 - 2 * t); i0[x] = i % f; i1[x] = (i + 1) % f }
    for (let y = 0; y < N; y++) {
      const r0 = i0[y] * f, r1 = i1[y] * f, w = wx[y]
      for (let x = 0; x < N; x++) { const a = g[r0 + i0[x]], b = g[r0 + i1[x]], c = g[r1 + i0[x]], d = g[r1 + i1[x]], t = wx[x]; out[y * N + x] += ((a + (b - a) * t) * (1 - w) + (c + (d - c) * t) * w) * amp }
    }
    total += amp; amp *= .55
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}
/** Rows of blocks: returns lookup(x, y) -> cell, filling edge distance (px) and position in the block. */
function courses(random, rows, perRow, { vary = .3, rowVary = 0, shift = 0 } = {}) {
  const cut = (n, v, off) => { const e = Array.from({ length: n + 1 }, (_, i) => i / n + (i && i < n ? (random() - .5) * v / n : 0)); return e.map(t => (t + off) * N) }
  const ry = cut(rows, rowVary, 0), rowOf = new Uint8Array(N), list = []
  for (let r = 0, y = 0; r < rows; r++) {
    for (; y < Math.min(N, Math.round(ry[r + 1])); y++) rowOf[y] = r
    const e = cut(perRow, vary, shift ? (r % 2) * shift / perRow : random() / perRow), cellOf = new Uint8Array(N), lo = new Float32Array(N), hi = new Float32Array(N)
    for (let c = 0; c < perRow; c++) for (let x = Math.ceil(e[c]); x < e[c + 1]; x++) { const k = ((x % N) + N) % N; cellOf[k] = c; lo[k] = x - e[c]; hi[k] = e[c + 1] - x }
    list.push({ cellOf, lo, hi, seed: Array.from({ length: perRow }, () => [random(), random(), random()]) })
  }
  const at = { edge: 0, u: 0, v: 0, w: 0, h: 0, seed: null }
  return (x, y) => {
    x &= M; y &= M
    const r = rowOf[y], row = list[r], v = y - ry[r], w = ry[r + 1] - y
    at.u = row.lo[x]; at.v = v; at.w = row.lo[x] + row.hi[x]; at.h = ry[r + 1] - ry[r]
    at.edge = Math.min(row.lo[x], row.hi[x], v, w); at.seed = row.seed[row.cellOf[x]]
    return at
  }
}

export function makeSurfaces() {
  const random = seeded(4077), count = LAYERS.length, colour = new Uint8Array(N * N * 4 * count), S = N / 2, surface = new Uint8Array(S * S * 4 * count)
  const A = noiseField(random, 4, 5), B = noiseField(random, 16, 4), C = noiseField(random, 64, 3), D = noiseField(random, 256, 1)
  const a = (x, y) => A[(y & M) * N + (x & M)], b = (x, y) => B[(y & M) * N + (x & M)], c = (x, y) => C[(y & M) * N + (x & M)], d = (x, y) => D[(y & M) * N + (x & M)]
  const height = new Float32Array(N * N), o = { h: 0, r: 0, g: 0, b: 0, rough: 1, mask: 0, metal: 0 }
  const grey = v => { o.r = o.g = o.b = v }, rgb = (r, g, bl, k = 1) => { o.r = r * k; o.g = g * k; o.b = bl * k }
  const st = (e0, e1, v) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }
  // Grain that runs along x: sample the noise stretched.
  const grain = (x, y) => c(x >> 4, y) * .6 + b(x >> 3, y * 2) * .4

  const rubble = courses(random, 9, 5, { vary: .75, rowVary: .5 }), ashlar = courses(random, 4, 3, { vary: .12, shift: .5 }), boards = courses(random, 1, 14, { vary: .1 })
  const tiles = courses(random, 9, 11, { vary: 0, shift: .5 }), slate = courses(random, 12, 9, { vary: .25, shift: .5 }), pave = courses(random, 5, 4, { vary: 0, shift: .5 })
  const setts = courses(random, 16, 16, { vary: .2, shift: .5 }), deck = courses(random, 12, 2, { vary: .3, shift: .5 }), brick = courses(random, 20, 8, { vary: .04, shift: .5 })
  const slab = courses(random, 1, 1), stone = [[178, 166, 146], [160, 152, 140], [190, 174, 148], [146, 140, 132], [172, 156, 130], [198, 188, 168]]

  const facade = kind => (x, y) => {
    // One bay (3.2 x 3 m) with a window, y up. Seen only from far away.
    const u = x / N, v = y / N, w = kind === 2 ? .36 : .17, h0 = kind === 2 ? .2 : .32, h1 = kind === 2 ? .84 : .8
    o.h = 0; o.rough = .9; o.mask = 0; o.metal = 0
    grey(228 + a(x, y) * 26)
    const dx = Math.abs(u - .5)
    if (v > h0 && v < h1 && dx < w) { o.mask = 1; o.rough = .3; const frame = dx > w - .02 || v < h0 + .02 || v > h1 - .02 || dx < .008; if (frame) rgb(214, 210, 200); else { rgb(66, 76, 86, .7 + (v - h0) * .9); o.metal = 1 } }
    else if (kind === 0 && v > h0 - .01 && v < h1 + .01 && dx < w + .15) { o.mask = 1; rgb(94, 74, 56) } else if (v > h0 - .035 && v <= h0 && dx < w + .04) grey(205)
  }
  const paint = {
    flat: () => { o.h = 0; grey(255); o.rough = 1 },
    plaster: (x, y) => { const s = a(x, y), f = c(x, y), g = d(x, y); o.h = f * 1.6 + g * 1.1 + b(x, y) * 2; grey(222 + s * 30 + (f - .5) * 10 + (g - .5) * 6); o.rough = .93 },
    rubble: (x, y) => {
      const p = rubble(x + (b(x, y) - .5) * 22, y + (b(x + 90, y + 40) - .5) * 20), e = st(1.5, 9, p.edge + (c(x, y) - .5) * 4), s = stone[Math.floor(p.seed[0] * 6)], k = .74 + p.seed[1] * .34 + (c(x, y) - .5) * .3 + (a(x, y) - .5) * .2
      o.h = e * 15 + e * p.seed[2] * 6 + c(x, y) * 4 + d(x, y) * 1.5
      rgb(s[0] * k * e + 104 * (1 - e), s[1] * k * e + 98 * (1 - e), s[2] * k * e + 88 * (1 - e)); o.rough = .9
    },
    ashlar: (x, y) => { const p = ashlar(x, y), e = st(1, 6, p.edge), k = 218 + p.seed[0] * 26 + (b(x, y) - .5) * 24 + (d(x, y) - .5) * 10; o.h = e * 8 + b(x, y) * 3 + d(x, y) * 1.2; grey(k * (.68 + .32 * e)); o.rough = .88 },
    boards: (x, y) => {
      const p = boards(x, y), e = st(.5, 3, p.edge), g = grain(y, x + p.seed[0] * 300), f = c(y >> 5, x * 3 & M), k = (.72 + p.seed[1] * .26 + (g - .5) * .5 + (f - .5) * .12) * (.35 + .65 * e)
      o.h = e * 9 + g * 3; rgb(226, 204 + p.seed[2] * 8, 178, k); o.rough = .78
    },
    beam: (x, y) => { const g = grain(x, y), k = .74 + (g - .5) * .62 + (a(x, y) - .5) * .16; o.h = g * 5; rgb(228, 208, 184, k); o.rough = .76 },
    tiles: (x, y) => {
      const p = tiles(x, y), u = p.u / p.w, v = p.v / p.h, arch = Math.sin(u * Math.PI), k = .66 + p.seed[0] * .3 + (b(x, y) - .5) * .26 + (a(x, y) - .5) * .2
      o.h = arch * 10 + (1 - v) * 15; rgb(248, 236, 226, k * (.5 + .5 * arch) * (v > .93 ? .5 : 1)); o.rough = .86
    },
    seam: (x, y) => { const u = (x % 128), e = Math.min(u, 128 - u), r = 1 - st(2, 5, e); o.h = r * 14 + b(x >> 2, y >> 4) * .8; grey((214 + (a(x, y) - .5) * 44) * (e > 5 && e < 8 ? .72 : 1)); o.rough = .42 + a(x + 50, y) * .16; o.metal = .55 },
    slate: (x, y) => { const p = slate(x, y), v = p.v / p.h, e = st(.5, 2.5, Math.min(p.u, p.w - p.u)), k = .62 + p.seed[0] * .34 + (c(x, y) - .5) * .2; o.h = (1 - v) * 11 + e * 4 + c(x, y) * 2; grey(246 * k * (.55 + .45 * e) * (v > .92 ? .5 : 1)); o.rough = .72 },
    concrete: (x, y) => { const s = slab(x, y), j = st(.8, 2.4, s.edge), k = 206 + (a(x, y) - .5) * 60 + (b(x, y) - .5) * 26 + (d(x, y) - .5) * 14; o.h = j * 5 + d(x, y) * .8 + b(x, y); grey(k * (.62 + .38 * j)); o.rough = .84 },
    paving: (x, y) => { const p = pave(x, y), e = st(.6, 3, p.edge), k = 196 + p.seed[0] * 32 + (b(x, y) - .5) * 28 + (d(x, y) - .5) * 20 + (a(x, y) - .5) * 26; o.h = e * 7 + d(x, y) * 1.4; grey(k * (.6 + .4 * e)); o.rough = .86 },
    asphalt: (x, y) => { const g = d(x, y), k = 196 + (g - .5) * 88 + (c(x, y) - .5) * 40 + (a(x, y) - .5) * 40; o.h = g * 5 + c(x, y) * 3; grey(k); o.rough = .9 - g * .08 },
    setts: (x, y) => { const p = setts(x + (c(x, y) - .5) * 5, y + (c(x + 77, y) - .5) * 5), e = st(.4, 4.5, p.edge), k = 186 + p.seed[0] * 46 + (d(x, y) - .5) * 20 + (a(x, y) - .5) * 26; o.h = e * 8 + d(x, y); rgb(k * (.62 + .38 * e), k * (.61 + .37 * e), k * (.59 + .36 * e)); o.rough = .78 },
    deck: (x, y) => { const p = deck(x, y), e = st(.8, 2.6, Math.min(p.v, p.h - p.v)), j = st(.3, 1.5, Math.min(p.u, p.w - p.u)), g = grain(x, y + p.seed[0] * 200), k = (.78 + p.seed[1] * .26 + (g - .5) * .45) * (.25 + .75 * e) * (.5 + .5 * j); o.h = e * 9 + g * 2.5; rgb(226, 206, 180, k); o.rough = .72 },
    grass: (x, y) => { const f = d(x, y) * .5 + c(x, y >> 1) * .5, k = .5 + f * .72 + (a(x, y) - .5) * .5; o.h = f * 12; rgb(98 + a(x, y) * 34, 122, 52, k); o.rough = 1 },
    leaf: (x, y) => { const f = c(x, y) * .55 + b(x, y) * .45, k = .28 + st(.3, .74, f) * .95 + (d(x, y) - .5) * .3; o.h = f * 34 + d(x, y) * 4; rgb(214 + a(x, y) * 40, 226, 168, k); o.rough = .92 },
    corrugated: (x, y) => { const s = Math.sin(x / N * Math.PI * 2 * 12); o.h = s * 7; grey((214 + (a(x, y) - .5) * 34) * (.86 + s * .14) * (y % 256 < 3 ? .8 : 1)); o.rough = .52; o.metal = .25 },
    louvre: (x, y) => {
      // One shutter leaf: frame with sloping slats and a middle rail.
      const u = x / N, v = y / N, rim = u < .12 || u > .88 || v < .06 || v > .94 || Math.abs(v - .5) < .025, s = (v * 26) % 1
      o.h = rim ? 26 : 6 + s * 16; grey((rim ? 236 : 120 + s * 112) * (.95 + (b(x >> 3, y) - .5) * .16)); o.rough = .66
    },
    farShutter: facade(0), farPlain: facade(1), farModern: facade(2),
    brick: (x, y) => { const p = brick(x, y), e = st(1, 3.5, p.edge), k = .7 + p.seed[0] * .36 + (c(x, y) - .5) * .3; o.h = e * 8 + c(x, y) * 3; rgb(176 * k * e + 172 * (1 - e), 100 * k * e + 160 * (1 - e), 76 * k * e + 146 * (1 - e)); o.rough = .9 },
    awning: (x, y) => { const s = (x % 128) < 64; o.h = b(x, y) * 3; grey(236 + (b(x, y) - .5) * 20); o.mask = s ? 1 : 0; o.rough = .95 },
    gravel: (x, y) => { const f = c(x, y) * .6 + d(x, y) * .4; o.h = f * 16; rgb(206, 196, 180, .55 + f * .75); o.rough = .97 },
    flowers: (x, y) => { const f = c(x + 40, y), k = .3 + b(x, y) * .9; if (f > .56) { o.mask = 0; grey(250 * (.6 + f * .5)) } else { o.mask = 1; rgb(74, 104, 44, k) } o.h = f * 40; o.rough = .9 },
    metal: (x, y) => { grey(236 + (b(x >> 4, y) - .5) * 20); o.h = 0; o.rough = .32 + b(x >> 4, y) * .1; o.metal = .85 },
    water: (x, y) => { const f = a(x, y) * .5 + b(x, y) * .5, w = 1 - Math.abs(b(x + a(x, y) * 90, y) - .5) * 9; o.h = f * 12; grey(176 + Math.max(0, w) * 62); o.rough = .12 },
    fabric: (x, y) => { const w = ((x >> 1) + (y >> 1)) & 1; o.h = w * 2 + b(x, y) * 3; grey(214 + w * 16 + (b(x, y) - .5) * 30); o.rough = .97 },
  }
  const byte = v => v < 0 ? 0 : v > 255 ? 255 : v
  LAYERS.forEach((name, layer) => {
    const fn = paint[name], base = layer * N * N * 4, sBase = layer * S * S * 4
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      o.mask = 0; o.metal = 0; fn(x, y); height[i] = o.h
      const k = base + i * 4; colour[k] = byte(o.r); colour[k + 1] = byte(o.g); colour[k + 2] = byte(o.b); colour[k + 3] = byte(o.rough * 255)
      if (!(x & 1) && !(y & 1)) { const s = sBase + ((y >> 1) * S + (x >> 1)) * 4; surface[s + 2] = o.mask * 255; surface[s + 3] = o.metal * 255 }
    }
    for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) {
      const dx = height[y * N + ((x + 2) & M)] - height[y * N + ((x - 2) & M)], dy = height[((y + 2) & M) * N + x] - height[((y - 2) & M) * N + x]
      const nx = -dx * .11, ny = -dy * .11, l = Math.hypot(nx, ny, 1), s = sBase + ((y >> 1) * S + (x >> 1)) * 4
      surface[s] = (nx / l * .5 + .5) * 255; surface[s + 1] = (ny / l * .5 + .5) * 255
    }
  })
  return { size: N, surfaceSize: S, count, colour, surface }
}
