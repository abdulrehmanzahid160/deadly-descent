// Textures drawn in the browser at start-up. All tile unless noted.
import * as THREE from 'three'
import { seeded, clamp, lerp, smoothstep } from '../core/noise.js'

const canvas2d = (w, h = w) => {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h
  return canvas.getContext('2d', { willReadFrequently: true })
}
/** Tiling smooth noise, 0..1: a sum of octaves on wrapped lattices. */
function tileNoise(size, period, octaves, seed, shape = v => v) {
  const out = new Float32Array(size * size), rng = seeded(seed)
  let amp = 1, total = 0
  for (let o = 0; o < octaves; o++, period *= 2, amp *= .5) {
    const lattice = Float32Array.from({ length: period * period }, rng), scale = period / size
    total += amp
    for (let y = 0, k = 0; y < size; y++) {
      const fy = y * scale, j = Math.floor(fy), ty = fy - j, v = ty * ty * (3 - 2 * ty), a = j % period * period, b = (j + 1) % period * period
      for (let x = 0; x < size; x++, k++) {
        const fx = x * scale, i = Math.floor(fx), tx = fx - i, u = tx * tx * (3 - 2 * tx), p = i % period, q = (i + 1) % period
        out[k] += shape(lerp(lerp(lattice[a + p], lattice[a + q], u), lerp(lattice[b + p], lattice[b + q], u), v)) * amp
      }
    }
  }
  for (let k = 0; k < out.length; k++) out[k] /= total
  return out
}
/** Stretch to use the full 0..1 range. */
function normalise(field) {
  let min = Infinity, max = -Infinity
  for (const v of field) { if (v < min) min = v; if (v > max) max = v }
  for (let k = 0; k < field.length; k++) field[k] = (field[k] - min) / (max - min)
  return field
}
/** Tiling cell pattern: distance to the nearest edge between random cells, 0 on the cracks. */
function cracks(size, cells, seed) {
  const rng = seeded(seed), px = Float32Array.from({ length: cells * cells }, rng), py = Float32Array.from({ length: cells * cells }, rng), out = new Float32Array(size * size)
  for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k++) {
    const fx = x / size * cells, fy = y / size * cells, i = Math.floor(fx), j = Math.floor(fy)
    let near = 9, second = 9
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = (j + b + cells) % cells * cells + (i + a + cells) % cells, d = Math.hypot(i + a + px[c] - fx, j + b + py[c] - fy)
      if (d < near) { second = near; near = d } else if (d < second) second = d
    }
    out[k] = second - near
  }
  return out
}
function pack(size, channels, options = {}) {
  const data = new Uint8Array(size * size * 4)
  for (let c = 0; c < 4; c++) for (let k = 0; k < size * size; k++) data[k * 4 + c] = clamp((channels[c]?.[k] ?? 1) * 255, 0, 255)
  return dataTexture(data, size, size, options)
}
export function dataTexture(data, w, h, { format = THREE.RGBAFormat, type = THREE.UnsignedByteType, wrap = THREE.RepeatWrapping, mipmaps = true, anisotropy = 1, srgb = false } = {}) {
  const texture = new THREE.DataTexture(data, w, h, format, type)
  texture.wrapS = texture.wrapT = wrap
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
  texture.generateMipmaps = mipmaps
  texture.anisotropy = anisotropy
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace
  texture.unpackAlignment = 1
  texture.needsUpdate = true
  return texture
}

/** Broad, medium, fine and ridged noise in r, g, b, a. */
export function makeNoise() {
  return pack(256, [
    normalise(tileNoise(256, 4, 5, 11)), normalise(tileNoise(256, 7, 5, 23)), normalise(tileNoise(256, 16, 4, 37)),
    normalise(tileNoise(256, 5, 5, 53, v => 1 - Math.abs(v * 2 - 1))),
  ])
}

/** detail: close-up brightness of grass (r), rock (g), gravel (b) and needles or litter (a). relief: see slopes(). */
export function makeDetail(anisotropy) {
  const size = 1024, rng = seeded(9021)
  // Draws near an edge are repeated on the other side, so the result tiles.
  const wrapped = (ctx, x, y, r, draw) => {
    for (const ox of [0, x < r ? size : x > size - r ? -size : null]) for (const oy of [0, y < r ? size : y > size - r ? -size : null])
      if (ox !== null && oy !== null) { ctx.save(); ctx.translate(x + ox, y + oy); draw(ctx); ctx.restore() }
  }
  const grey = v => `rgb(${v},${v},${v})`
  const read = ctx => { const { data } = ctx.getImageData(0, 0, size, size), out = new Float32Array(size * size); for (let k = 0; k < out.length; k++) out[k] = data[k * 4] / 255; return out }
  const grass = canvas2d(size); grass.fillStyle = grey(70); grass.fillRect(0, 0, size, size); grass.lineCap = 'round'
  for (let i = 0; i < 15000; i++) {
    const t = i / 15000, length = 14 + rng() * 34, angle = rng() * 6.28, bend = (rng() - .5) * 16, shade = 48 + t * 95 + rng() * 75
    wrapped(grass, rng() * size, rng() * size, 50, c => { c.rotate(angle); c.strokeStyle = grey(shade); c.lineWidth = 1.2 + rng() * 2; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(length / 2, bend, length, bend * .4); c.stroke() })
  }
  const gravel = canvas2d(size); gravel.fillStyle = grey(74); gravel.fillRect(0, 0, size, size)
  for (let i = 0; i < 5200; i++) {
    const r = 2.5 + rng() ** 4 * 19 * (1 - i / 9000), shade = 88 + rng() * 105, squash = .62 + rng() * .3, angle = rng() * 6.28
    wrapped(gravel, rng() * size, rng() * size, r + 6, c => {
      c.fillStyle = 'rgba(20,20,20,.55)'; c.beginPath(); c.ellipse(1.2, 1.8, r + 1, r * squash + 1, angle, 0, 6.3); c.fill()
      const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, grey(Math.min(235, shade * 1.25))); g.addColorStop(1, grey(shade * .68))
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, r, r * squash, angle, 0, 6.3); c.fill()
    })
  }
  const litter = canvas2d(size); litter.fillStyle = grey(84); litter.fillRect(0, 0, size, size)
  for (let i = 0; i < 9000; i++) {
    const length = 6 + rng() * 20, angle = rng() * 6.28, shade = 40 + rng() * 150
    wrapped(litter, rng() * size, rng() * size, 30, c => {
      c.rotate(angle); c.fillStyle = c.strokeStyle = grey(shade)
      if (i % 5) { c.lineWidth = 1 + rng() * 1.4; c.beginPath(); c.moveTo(0, 0); c.lineTo(length, 0); c.stroke() } else { c.beginPath(); c.ellipse(0, 0, length * .5, length * .26, 0, 0, 6.3); c.fill() }
    })
  }
  const half = 512, coarse = tileNoise(half, 6, 6, 71, v => 1 - Math.abs(v * 2 - 1)), wide = cracks(half, 7, 5), fine = cracks(half, 23, 6), grain = tileNoise(half, 64, 3, 72)
  const rock = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y >> 1) * half + (x >> 1), split = Math.min(smoothstep(0, .09, wide[k] + (coarse[k] - .5) * .1), .5 + .5 * smoothstep(0, .14, fine[k]))
    rock[y * size + x] = clamp((.12 + coarse[k] * .62 + (grain[k] - .5) * .5) * (.45 + .55 * split), 0, 1)
  }
  const stones = read(gravel)
  return { detail: pack(size, [read(grass), rock, stones, read(litter)], { anisotropy }), relief: slopes(size, rock, stones, anisotropy) }
}

/** Slopes of two tiling height fields, at half size and softened so that close-ups stay smooth: rock in rg, stones in ba. */
function slopes(size, first, second, anisotropy) {
  const n = size / 2, data = new Uint8Array(n * n * 4)
  ;[first, second].forEach((field, f) => {
    const small = new Float32Array(n * n), soft = new Float32Array(n * n)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * 2 * size + x * 2; small[y * n + x] = (field[k] + field[k + 1] + field[k + size] + field[k + size + 1]) / 4 }
    const at = (a, x, y) => a[((y + n) % n) * n + (x + n) % n]
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) soft[y * n + x] = (at(small, x, y) * 2 + at(small, x - 1, y) + at(small, x + 1, y) + at(small, x, y - 1) + at(small, x, y + 1)) / 6
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = (y * n + x) * 4 + f * 2
      data[k] = clamp(127.5 + (at(soft, x + 1, y) - at(soft, x - 1, y)) * 260, 0, 255); data[k + 1] = clamp(127.5 + (at(soft, x, y + 1) - at(soft, x, y - 1)) * 260, 0, 255)
    }
  })
  return dataTexture(data, n, n, { anisotropy })
}

/** Turns a drawn canvas into a texture whose clear pixels keep a leaf colour, so mipmaps get no dark fringe. */
function foliage(ctx, w, h, anisotropy) {
  const { data } = ctx.getImageData(0, 0, w, h), cells = 2, sums = Array.from({ length: cells }, () => [0, 0, 0, 1e-6]), cw = w / cells
  for (let k = 0; k < w * h; k++) { const a = data[k * 4 + 3]; if (a > 128) { const s = sums[Math.floor(k % w / cw)]; for (let c = 0; c < 3; c++) s[c] += data[k * 4 + c]; s[3]++ } }
  for (let k = 0; k < w * h; k++) if (data[k * 4 + 3] < 100) { const s = sums[Math.floor(k % w / cw)]; for (let c = 0; c < 3; c++) data[k * 4 + c] = s[c] / s[3] }
  return dataTexture(new Uint8Array(data.buffer), w, h, { wrap: THREE.ClampToEdgeWrapping, srgb: true, anisotropy })
}

/** Left half: a conifer branch growing up from the bottom. Right half: a spray of leaves. Row 0 is the bottom. */
export function makeFoliage(anisotropy) {
  const size = 512, ctx = canvas2d(size * 2, size), rng = seeded(12891)
  ctx.lineCap = 'round'
  const needles = (x, y, angle, length, light) => {
    const steps = Math.ceil(length / 2.6), dx = Math.cos(angle), dy = Math.sin(angle)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, nx = x + dx * length * t, ny = y + dy * length * t, l = (11 + rng() * 6) * (1 - t * .45)
      const g = 50 + rng() * 34 + light * 26 + t * 14
      ctx.strokeStyle = `rgb(${g * (.58 + rng() * .1)},${g},${g * (.5 + rng() * .12)})`; ctx.lineWidth = 1.7
      for (const side of [-1, 1]) { const a = angle + side * (.62 + rng() * .35); ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + Math.cos(a) * l, ny + Math.sin(a) * l); ctx.stroke() }
    }
  }
  const twig = (x, y, angle, length, depth) => {
    ctx.strokeStyle = '#4a3b2a'; ctx.lineWidth = depth > 1 ? 4 : 2
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length); ctx.stroke()
    if (depth > 0) for (let d = length * .16; d < length * .95; d += depth > 1 ? 27 : 19) for (const side of [-1, 1]) {
      const t = d / length, reach = depth > 1 ? length * .42 * Math.sin(Math.PI * (.2 + t * .72)) : length * .4 * (1 - t * .7)
      twig(x + Math.cos(angle) * d, y + Math.sin(angle) * d, angle + side * (.92 - t * .3 + (rng() - .5) * .16), reach * (.85 + rng() * .3), depth - 1)
    }
    needles(x, y, angle, length, depth > 1 ? 0 : depth ? .3 : .8)
  }
  twig(256, 4, Math.PI / 2, 486, 2)
  ctx.save(); ctx.beginPath(); ctx.rect(size, 0, size, size); ctx.clip()
  ctx.strokeStyle = '#54452f'
  for (let i = 0; i < 13; i++) { const a = rng() * 6.28; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(size * 1.5, 256); ctx.lineTo(size * 1.5 + Math.cos(a) * 190, 256 + Math.sin(a) * 190); ctx.stroke() }
  for (let i = 0; i < 640; i++) {
    const a = rng() * 6.28, d = Math.sqrt(rng()) * 222 * (.86 + .14 * Math.sin(a * 5)), l = 13 + rng() * 12, t = i / 640, g = 62 + t * 46 + rng() * 34
    ctx.save(); ctx.translate(size * 1.5 + Math.cos(a) * d, 256 + Math.sin(a) * d); ctx.rotate(a + (rng() - .5) * 2.4)
    ctx.fillStyle = `rgb(${g * (.66 + rng() * .16)},${g},${g * .36})`
    ctx.beginPath(); ctx.moveTo(-l, 0); ctx.quadraticCurveTo(0, -l * .62, l, 0); ctx.quadraticCurveTo(0, l * .62, -l, 0); ctx.fill()
    ctx.strokeStyle = 'rgba(210,225,150,.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-l, 0); ctx.lineTo(l, 0); ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
  return foliage(ctx, size * 2, size, anisotropy)
}

/** Four tufts side by side: short grass, tall grass, seed heads, flowers. Red and green carry shade and a colour mix; blue marks petals. */
export function makeTufts() {
  const w = 256, h = 128, ctx = canvas2d(w * 4, h), rng = seeded(331)
  ctx.lineCap = 'round'
  for (let cell = 0; cell < 4; cell++) {
    ctx.save(); ctx.beginPath(); ctx.rect(cell * w, 0, w, h); ctx.clip(); ctx.translate(cell * w, 0)
    const blades = [150, 120, 95, 95][cell]
    for (let i = 0; i < blades; i++) {
      const x = 18 + rng() * (w - 36), centre = 1 - Math.abs(x / w - .5) * 1.5, tall = (cell === 0 ? 46 : 74) * (.45 + rng() * .75) * (.4 + .6 * centre), lean = (rng() - .5) * tall * .8
      const g = ctx.createLinearGradient(0, 0, 0, tall), shade = 90 + rng() * 120
      g.addColorStop(0, `rgb(${shade * .42},${rng() * 90},0)`); g.addColorStop(1, `rgb(${shade * 1.1},${60 + rng() * 150},0)`)
      ctx.strokeStyle = g; ctx.lineWidth = 1.7 + rng() * 1.9
      ctx.beginPath(); ctx.moveTo(x, -2); ctx.quadraticCurveTo(x + lean * .25, tall * .6, x + lean, tall); ctx.stroke()
      if (cell === 2 && i % 3 === 0) { ctx.fillStyle = `rgb(${190 + rng() * 40},255,0)`; ctx.beginPath(); ctx.ellipse(x + lean, tall + 3, 2.2, 7, -lean * .01, 0, 6.3); ctx.fill() }
      if (cell === 3 && i % 6 === 0) for (let p = 0; p < 6; p++) {
        ctx.fillStyle = p === 5 ? 'rgb(150,255,120)' : `rgb(${205 + rng() * 50},0,255)`
        ctx.beginPath(); const a = p * 1.257; ctx.ellipse(x + lean + (p < 5 ? Math.cos(a) * 4.4 : 0), tall + (p < 5 ? Math.sin(a) * 3.4 : 0), 3.6, 2.9, a, 0, 6.3); ctx.fill()
      }
    }
    ctx.restore()
  }
  const { data } = ctx.getImageData(0, 0, w * 4, h)
  for (let k = 0; k < data.length; k += 4) if (data[k + 3] < 100) { data[k] = 130; data[k + 1] = 80; data[k + 2] = 0 }
  return dataTexture(new Uint8Array(data.buffer), w * 4, h, { wrap: THREE.ClampToEdgeWrapping })
}

/** Ripple normals for the lake: xz in rg, height in b. */
export function makeRipples() {
  const size = 256, a = tileNoise(size, 6, 5, 91), b = tileNoise(size, 11, 4, 92, v => 1 - Math.abs(v * 2 - 1)), data = new Uint8Array(size * size * 4)
  const h = (x, y) => { const k = ((y + size) % size) * size + (x + size) % size; return a[k] * .8 + b[k] * .35 }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = (y * size + x) * 4
    data[k] = clamp(128 + (h(x - 1, y) - h(x + 1, y)) * 1500, 0, 255); data[k + 1] = clamp(128 + (h(x, y - 1) - h(x, y + 1)) * 1500, 0, 255); data[k + 2] = h(x, y) * 220; data[k + 3] = 255
  }
  return dataTexture(data, size, size, { anisotropy: 4 })
}
