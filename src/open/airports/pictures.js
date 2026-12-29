// Pictures for the airports: airline liveries, terminal signs and boards. Same idea as buildings/atlas.js, on two layers of its own.
// RECTS is pure data (used by the layout in Node); paintPictures() draws them in the browser.
import { mat, GLOW } from '../buildings/mesh.js'
import { seeded } from '../core/noise.js'

const S = 1024, RECTS = {}, JOBS = []
function put(name, layer, x, y, w, h, paint) {
  const p = 1.5
  RECTS[name] = { layer, uv: [(x + p) / S, 1 - (y + h - p) / S, (x + w - p) / S, 1 - (y + p) / S] }
  JOBS.push({ layer, x, y, w, h, paint })
}
export const PICTURE_LAYERS = 2
export const pictureRect = name => { const r = RECTS[name]; if (!r) throw new Error(`No airport picture "${name}"`); return r }
export const pictureMat = (name, { glow = 0, mode = GLOW.night, tint = 0xffffff } = {}) => mat('pics', pictureRect(name).layer, tint, { glow, mode })
/** Picture on an upright rectangle in a wall frame. */
export const show = (w, name, x0, y0, x1, y1, z = 0, opt = {}) => w.pane(pictureMat(name, opt), x0, y0, x1, y1, z, { uv: pictureRect(name).uv, shade: opt.shade ?? 1 })

const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
const grey = v => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})` }
const fade = (g, x, y, w, h, stops) => { const l = g.createLinearGradient(x, y, x, y + h); stops.forEach(([t, c]) => l.addColorStop(t, c)); g.fillStyle = l; g.fillRect(x, y, w, h) }
const SANS = '"Segoe UI", Arial, sans-serif'
const text = (g, str, x, y, size, colour, { align = 'center', weight = 600, max, italic = false } = {}) => { g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${SANS}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = colour; g.fillText(str, x, y, max) }

// ---- airliners ----
/** Body length and the height range the side picture covers (see airliner.js). */
export const BODY = { length: 34, y0: -1.95, y1: 1.95 }
export const FIN = { d0: 25, d1: 35, y0: 1, y1: 8 }
export const LIVERIES = [
  { white: '#f3f5f6', main: '#10305c', line: '#2fa7b8', belly: 0x10305c, engine: 0x10305c, winglet: 0x10305c, title: 'ALPINE AIR', letters: '#10305c' },
  { white: '#f6f4f0', main: '#c8402a', line: '#f0a83a', belly: 0xd9d8d3, engine: 0xf3f1ec, winglet: 0xc8402a, title: 'edelwind', letters: '#c8402a' },
]
/** Night picture of something under floodlights: the day picture, much darker. */
const floodlit = (g, w, h) => fill(g, 'rgba(0,0,0,.84)', 0, 0, w, h)
LIVERIES.forEach((livery, i) => {
  put(`body${i}`, 0, 0, i * 200, 1024, 200, (g, w, h, pass) => {
    const X = d => d / BODY.length * w, Y = y => (BODY.y1 - y) / (BODY.y1 - BODY.y0) * h
    if (pass === 'gloss') return fill(g, grey(.27), 0, 0, w, h)
    fill(g, livery.white, 0, 0, w, h)
    // The colour runs along the belly and sweeps up into the tail.
    const sweep = off => {
      g.beginPath(); g.moveTo(0, h)
      if (i === 0) { g.lineTo(0, Y(-.95 + off)); g.bezierCurveTo(X(14), Y(-.95 + off), X(20), Y(-1.1 + off), X(25.5 - off * 2), Y(2.1)); g.lineTo(w, 0) } else { g.moveTo(X(22 - off * 2.4), h); g.bezierCurveTo(X(25 - off * 2), Y(-.8), X(26 - off * 2), Y(.6), X(27.5 - off * 2), 0); g.lineTo(w, 0) }
      g.lineTo(w, h); g.closePath(); g.fill()
    }
    g.fillStyle = livery.line; sweep(.2); g.fillStyle = livery.main; sweep(0)
    // Skin joints, doors and hatches.
    g.strokeStyle = 'rgba(60,72,84,.16)'; g.lineWidth = 1
    for (let d = 3.6; d < 33; d += 2.45) { g.beginPath(); g.moveTo(X(d), 0); g.lineTo(X(d), h); g.stroke() }
    for (const y of [1.05, -.75]) { g.beginPath(); g.moveTo(X(3), Y(y)); g.lineTo(X(29), Y(y)); g.stroke() }
    const hatch = (d, y0, dw, dh, c = 'rgba(40,50,60,.75)') => { g.strokeStyle = c; g.lineWidth = 1.6; g.beginPath(); g.roundRect(X(d), Y(y0 + dh), X(dw), Y(0) - Y(dh), 5); g.stroke() }
    hatch(4.7, -.62, .86, 1.9); hatch(26.1, -.62, .8, 1.85); hatch(14.9, -.1, .55, .95); hatch(16.1, -.1, .55, .95)
    hatch(8, -1.5, 1.8, .95, 'rgba(150,165,180,.5)'); hatch(21.5, -1.45, 1.7, .9, 'rgba(150,165,180,.5)')
    fill(g, '#39434c', X(5.02), Y(.62), 5, 8); fill(g, '#39434c', X(26.4), Y(.62), 5, 8)
    if (pass === 'night') floodlit(g, w, h)
  })
  put(`fin${i}`, 0, i * 256, 400, 256, 256, (g, w, h, pass) => {
    if (pass === 'gloss') return fill(g, grey(.27), 0, 0, w, h)
    fill(g, livery.main, 0, 0, w, h)
    if (i === 0) {
      // Two peaks with a teal foreslope.
      const peak = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill() }
      peak(livery.line, [[60, 200], [150, 108], [250, 200]]); peak('#ffffff', [[100, 176], [172, 66], [206, 122], [190, 132], [176, 120], [162, 142], [148, 134]]); peak('#dfe9f0', [[172, 66], [240, 176], [206, 160], [190, 132], [206, 122]])
    } else {
      // A simple white flower.
      g.save(); g.translate(170, 112); for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillStyle = k % 2 ? '#ffffff' : '#fbe9e2'; g.beginPath(); g.ellipse(0, -30, 11, 28, 0, 0, 7); g.fill() } g.fillStyle = livery.line; g.beginPath(); g.arc(0, 0, 12, 0, 7); g.fill(); g.restore()
    }
    if (pass === 'night') fill(g, 'rgba(0,0,0,.72)', 0, 0, w, h)
  })
  put(`title${i}`, 0, 512, 400 + i * 110, 512, 110, (g, w, h, pass) => {
    if (pass === 'gloss') return fill(g, grey(.27), 0, 0, w, h)
    fill(g, livery.white, 0, 0, w, h); text(g, livery.title, w / 2, h / 2 + 2, i ? 100 : 84, livery.letters, { weight: i ? 700 : 800, italic: !i, max: w - 14 })
    if (pass === 'night') floodlit(g, w, h)
  })
})
put('tanker', 0, 512, 620, 512, 120, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, grey(.3), 0, 0, w, h)
  if (pass === 'night') return fill(g, '#000', 0, 0, w, h)
  fill(g, '#eceeee', 0, 0, w, h); fill(g, '#c3261f', 0, 88, w, 14); text(g, 'JET A-1', 26, 48, 62, '#1f2d38', { align: 'left', weight: 800 }); text(g, 'ALPINA', w - 24, 48, 44, '#c3261f', { align: 'right', weight: 800, italic: true })
})
put('bridge', 0, 0, 656, 512, 90, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, grey(.4), 0, 0, w, h)
  fill(g, '#e9ecee', 0, 0, w, h); fill(g, '#17456e', 0, 58, w, 20)
  text(g, 'VALLEY INTERNATIONAL', w / 2, 32, 30, '#17456e', { weight: 700 })
  if (pass === 'night') fill(g, 'rgba(0,0,0,.8)', 0, 0, w, h)
})
for (let i = 1; i <= 3; i++) put(`stand${i}`, 0, (i - 1) * 130, 750, 128, 128, (g, w, h, pass) => { fill(g, pass === 'gloss' ? grey(.5) : '#f2b81e', 0, 0, w, h); if (pass !== 'gloss') { text(g, `A${i}`, w / 2, h / 2 + 4, 78, '#15191c', { weight: 800 }) } })
for (let i = 1; i <= 2; i++) put(`hall${i}`, 0, 390 + (i - 1) * 162, 750, 160, 200, (g, w, h, pass) => { fill(g, pass === 'gloss' ? grey(.55) : pass === 'night' ? '#000' : '#26343f', 0, 0, w, h); if (pass !== 'gloss') text(g, String(i), w / 2, h / 2 + 8, 190, '#f4f6f6', { weight: 800 }) })
put('apron', 0, 720, 750, 300, 100, (g, w, h, pass) => { fill(g, pass === 'gloss' ? grey(.5) : '#b3261e', 0, 0, w, h); if (pass !== 'gloss') { text(g, 'AIRCRAFT APRON', w / 2, 34, 32, '#fff', { weight: 800 }); text(g, 'Give way to aircraft', w / 2, 70, 24, '#fff') } })

// ---- terminal ----
put('board', 1, 0, 0, 640, 256, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, grey(.25), 0, 0, w, h)
  fill(g, '#0b1218', 0, 0, w, h); fill(g, '#f2b81e', 0, 0, w, 34); text(g, 'Departures', 14, 18, 24, '#11171b', { align: 'left', weight: 800 }); text(g, '13:42', w - 14, 18, 24, '#11171b', { align: 'right', weight: 800 })
  const rows = [['13:55', 'Zürich', 'AA 214', 'A1', 'Boarding'], ['14:10', 'Geneva', 'EW 81', 'A2', 'Go to gate'], ['14:25', 'London City', 'AA 902', 'A3', 'On time'], ['14:40', 'Innsbruck', 'EW 12', 'A2', 'On time'], ['15:05', 'Milano Linate', 'AA 338', 'A1', 'On time'], ['15:30', 'Copenhagen', 'EW 455', 'A3', 'Delayed'], ['16:15', 'Wien', 'AA 120', 'A1', 'On time']]
  rows.forEach((r, i) => { const y = 52 + i * 29; if (i % 2) fill(g, '#121c24', 0, y - 14, w, 29); [[14, r[0], '#ffd75e'], [110, r[1], '#fff'], [350, r[2], '#b8c7d1'], [450, r[3], '#fff'], [510, r[4], i ? r[4] === 'Delayed' ? '#ff7a5c' : '#7fe0a0' : '#ffd75e']].forEach(([x, s, c]) => text(g, s, x, y, 21, c, { align: 'left' })) })
})
const strip = (name, x, y, w, h, back, front, str, size) => put(name, 1, x, y, w, h, (g, bw, bh, pass) => { fill(g, pass === 'gloss' ? grey(.35) : back, 0, 0, bw, bh); if (pass !== 'gloss') text(g, str, bw / 2, bh / 2 + 2, size, front, { weight: 700, max: bw - 16 }) })
strip('checkin', 640, 0, 384, 62, '#17303f', '#ffffff', 'Check-in   Bag drop', 38)
strip('depart', 640, 64, 384, 62, '#17303f', '#ffffff', 'Departures  ·  Arrivals', 34)
strip('gates', 640, 128, 384, 62, '#f2b81e', '#15191c', 'Gates  A1 – A3', 40)
strip('coffee', 640, 192, 384, 62, '#2c1d14', '#f6dcae', 'Café Edelweiss', 40)
put('mural', 1, 0, 256, 1024, 200, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, grey(.8), 0, 0, w, h)
  fade(g, 0, 0, w, h, [[0, '#7fb2cf'], [.5, '#d7e4e4'], [.75, '#f2d9b4'], [1, '#e9c79a']])
  const range = (y0, amp, c, snow, k) => {
    const at = x => y0 - (Math.abs(Math.sin(x * .0071 * k + k * 2)) * .62 + Math.abs(Math.sin(x * .0193 * k + 1)) * .28 + Math.abs(Math.sin(x * .047 * k)) * .1) * amp
    g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, at(x)); g.lineTo(w, h); g.fill()
    if (snow) { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); for (let x = 0; x <= w; x += 4) g.lineTo(x, at(x)); for (let x = w; x >= 0; x -= 4) g.lineTo(x, at(x) + Math.max(0, y0 - amp * .42 - at(x)) * (.45 + .28 * Math.abs((x * .043) % 2 - 1) + .22 * Math.abs((x * .117) % 2 - 1))); g.fill() }
  }
  range(150, 130, '#7d95a8', true, 1); range(170, 84, '#50718a', false, 1.6); range(190, 52, '#2f5563', false, 2.3); range(204, 34, '#1f3f44', false, 3.7)
  if (pass === 'night') fill(g, 'rgba(0,0,0,.35)', 0, 0, w, h)
})
put('lounge', 1, 0, 456, 1024, 200, (g, w, h, pass) => {
  // Shops along the gallery, from left to right.
  if (pass === 'gloss') return fill(g, grey(.6), 0, 0, w, h)
  const r = seeded(17); fill(g, '#cfc7ba', 0, 0, w, h)
  ;[['MARKET', '#2f5d46', '#e8c98c'], ['BOOKS & NEWS', '#22405e', '#dcd2be'], ['CAFÉ', '#4a2c1a', '#d99e58'], ['WATCHES', '#16191c', '#cfd3d4']].forEach(([name, back, stock], i) => {
    const x = i * 256 + 8; fill(g, back, x, 14, 240, 178); fill(g, '#fff1d6', x + 12, 56, 216, 124)
    for (let s = 0; s < 3; s++) { fill(g, '#8c6c4c', x + 16, 92 + s * 36, 208, 4); for (let k = 0; k < 14; k++) { const t = 10 + r() * 16; g.fillStyle = r() > .5 ? stock : `hsl(${r() * 360},38%,${40 + r() * 28}%)`; g.fillRect(x + 20 + k * 14.4, 92 + s * 36 - t, 11, t) } }
    fill(g, 'rgba(40,26,14,.55)', x + 88, 110, 64, 70); text(g, name, x + 120, 35, 26, '#fff', { weight: 700 })
  })
  if (pass === 'day') fill(g, 'rgba(20,26,32,.22)', 0, 0, w, h)
})
const guide = (name, x, w, back, front, big, small) => put(name, 1, x, 660, w, 96, (g, bw, bh, pass) => { fill(g, pass === 'gloss' ? grey(.45) : back, 0, 0, bw, bh); if (pass === 'gloss') return; g.strokeStyle = front; g.lineWidth = 3; g.strokeRect(5, 5, bw - 10, bh - 10); text(g, big, bw / 2, 36, 38, front, { weight: 700, max: bw - 30 }); text(g, small, bw / 2, 72, 24, front, { max: bw - 30 }) })
guide('toTerminal', 0, 340, '#1d4f8c', '#ffffff', '◄  Terminal', 'Drop-off'); guide('toApron', 342, 340, '#b3261e', '#ffffff', '▲  Apron', 'Hangars 1 · 2'); guide('toParking', 684, 340, '#1d4f8c', '#ffffff', 'P  Parking  ►', 'Short stay')
put('blueprint', 1, 0, 760, 384, 200, (g, w, h, pass) => {
  if (pass !== 'day') return fill(g, pass === 'gloss' ? grey(.4) : '#000', 0, 0, w, h)
  fill(g, '#1c3b57', 0, 0, w, h); g.strokeStyle = 'rgba(190,220,240,.18)'; g.lineWidth = 1; for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke() } for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke() }
  g.strokeStyle = '#e3eef5'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(60, 100); g.bezierCurveTo(74, 82, 120, 82, 150, 84); g.lineTo(300, 94); g.lineTo(330, 70); g.lineTo(338, 70); g.lineTo(332, 104); g.lineTo(332, 130); g.lineTo(322, 130); g.lineTo(300, 106); g.lineTo(150, 116); g.bezierCurveTo(120, 118, 74, 118, 60, 100); g.stroke()
  g.beginPath(); g.moveTo(128, 84); g.lineTo(136, 14); g.lineTo(168, 14); g.lineTo(176, 85); g.moveTo(128, 116); g.lineTo(136, 186); g.lineTo(168, 186); g.lineTo(176, 115); g.moveTo(56, 70); g.lineTo(56, 130); g.stroke()
})
put('rug', 1, 386, 760, 256, 200, (g, w, h, pass) => {
  if (pass !== 'day') return fill(g, pass === 'gloss' ? grey(.98) : '#000', 0, 0, w, h)
  fill(g, '#d8cfbf', 0, 0, w, h); const r = seeded(3); for (let i = 0; i < 2600; i++) fill(g, r() > .5 ? 'rgba(255,255,255,.2)' : 'rgba(90,76,60,.16)', r() * w, r() * h, 3, 1)
  g.strokeStyle = '#3a4a55'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.lineWidth = 2; for (let x = 30; x < w - 30; x += 28) { g.beginPath(); g.moveTo(x, 26); g.lineTo(x + 14, h / 2); g.lineTo(x, h - 26); g.stroke() }
})
put('shelf', 1, 644, 760, 380, 200, (g, w, h, pass) => {
  if (pass !== 'day') return fill(g, pass === 'gloss' ? grey(.7) : '#000', 0, 0, w, h)
  fill(g, '#2b3136', 0, 0, w, h); const r = seeded(29)
  for (let s = 0; s < 4; s++) { const y = 48 + s * 49; for (let x = 8; x < w - 30;) { const b = 18 + r() * 34, t = 16 + r() * 22; fill(g, ['#b98b52', '#c7a06a', '#3f6787', '#a63a2c', '#d8d5cc', '#5c6a52'][Math.floor(r() * 6)], x, y - t, b, t); fill(g, 'rgba(255,255,255,.55)', x + 4, y - t + 5, b * .4, 5); x += b + 3 + r() * 8 } fill(g, '#d07a22', 0, y, w, 5) }
  for (const x of [0, w / 2 - 3, w - 6]) fill(g, '#355a86', x, 0, 6, h)
})

/** Returns { size, count, colour, glow, glowSize } as byte arrays, rows bottom to top (the same layout as paintAtlas). */
export function paintPictures() {
  const G = S / 2, colour = new Uint8Array(S * S * 4 * PICTURE_LAYERS), glow = new Uint8Array(G * G * 4 * PICTURE_LAYERS)
  const make = size => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }) }
  const passes = [['day', '#777'], ['night', '#000'], ['gloss', grey(.6)]].map(([pass, base]) => ({ pass, base, g: make(S) })), small = make(G)
  for (let layer = 0; layer < PICTURE_LAYERS; layer++) {
    for (const { pass, base, g } of passes) {
      fill(g, base, 0, 0, S, S)
      for (const job of JOBS) if (job.layer === layer) { g.save(); g.beginPath(); g.rect(job.x, job.y, job.w, job.h); g.clip(); g.translate(job.x, job.y); job.paint(g, job.w, job.h, pass); g.restore() }
    }
    const day = passes[0].g.getImageData(0, 0, S, S).data, rough = passes[2].g.getImageData(0, 0, S, S).data, row = S * 4
    for (let y = 0; y < S; y++) {
      const from = (S - 1 - y) * row, to = (layer * S + y) * row
      for (let x = 0; x < row; x += 4) { colour[to + x] = day[from + x]; colour[to + x + 1] = day[from + x + 1]; colour[to + x + 2] = day[from + x + 2]; colour[to + x + 3] = rough[from + x] }
    }
    small.drawImage(passes[1].g.canvas, 0, 0, G, G)
    const night = small.getImageData(0, 0, G, G).data
    for (let y = 0; y < G; y++) glow.set(night.subarray((G - 1 - y) * G * 4, (G - y) * G * 4), (layer * G + y) * G * 4)
  }
  return { size: S, glowSize: G, count: PICTURE_LAYERS, colour, glow }
}
