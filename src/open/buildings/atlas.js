// Picture atlas: windows, shop interiors, signs and small printed things. RECTS is pure data (used by the layout in Node);
// paintAtlas() draws the pictures on canvases: colour (with roughness in alpha) and what glows at night.
import { seeded } from '../core/noise.js'

const S = 1024, RECTS = {}, JOBS = []
/** layer, pixel box (y down), painter(g, w, h, pass) with pass 'day' | 'night' | 'gloss'. */
function put(name, layer, x, y, w, h, paint) {
  const p = 1.5 // Half a texel or more of margin so mipmaps do not bleed.
  RECTS[name] = { layer, uv: [(x + p) / S, 1 - (y + h - p) / S, (x + w - p) / S, 1 - (y + p) / S], aspect: w / h }
  JOBS.push({ layer, x, y, w, h, paint })
}
export const rect = name => { const r = RECTS[name]; if (!r) throw new Error(`No atlas picture "${name}"`); return r }
/** Part of a picture, in 0..1 from its lower left. */
export const crop = (name, u0, v0, u1, v1) => { const { layer, uv } = rect(name), w = uv[2] - uv[0], h = uv[3] - uv[1]; return { layer, uv: [uv[0] + w * u0, uv[1] + h * v0, uv[0] + w * u1, uv[1] + h * v1] } }

const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
const shade = (g, x, y, w, h, stops, across = false) => { const l = g.createLinearGradient(x, y, across ? x + w : x, across ? y : y + h); stops.forEach(([t, c]) => l.addColorStop(t, c)); g.fillStyle = l; g.fillRect(x, y, w, h) }
const gloss = v => { const k = Math.round(v * 255); return `rgb(${k},${k},${k})` }

// ---- windows ----
const FRAMES = [['#e9e6de', '#b9b5aa'], ['#7a5436', '#4d331f'], ['#3a3f43', '#1f2326'], ['#dfe3e0', '#a8afac']]
function glazing(g, x, y, w, h, pass, v, random) {
  if (pass === 'gloss') return fill(g, gloss(.05), x, y, w, h)
  const night = pass === 'night'
  // Dark room behind reflective glass, with curtains, a blind or a plant.
  shade(g, x, y, w, h, night ? [[0, '#ffdca0'], [.55, '#f6b968'], [1, '#b9722f']] : [[0, '#5d6f7e'], [.4, '#33404a'], [1, '#1c2328']])
  if (!night) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = 'rgba(190,212,228,.13)'; g.beginPath(); g.moveTo(x + w * .1, y); g.lineTo(x + w * .55, y); g.lineTo(x + w * .15, y + h); g.lineTo(x - w * .3, y + h); g.fill(); g.restore() }
  const cloth = night ? 'rgba(255,214,150,' : 'rgba(224,220,208,'
  const curtain = (cx, cw) => { for (let i = 0; i < cw; i += 3) fill(g, `${cloth}${.42 + .4 * Math.abs(Math.sin(i * .5 + v))})`, cx + i, y, 3, h) }
  if (v % 4 === 0) { curtain(x, w * .2); curtain(x + w * .8, w * .2) } else if (v % 4 === 1) { curtain(x, w * .38); curtain(x + w * .62, w * .38) } else if (v % 4 === 2) {
    const d = h * (.25 + random() * .4); for (let i = 0; i < d; i += 5) { fill(g, night ? '#ffd9a2' : '#b9b6aa', x, y + i, w, 4); fill(g, night ? '#d9a360' : '#807d74', x, y + i + 4, w, 1) }
  } else { fill(g, night ? '#5a3417' : '#27351f', x + w * .3, y + h * .62, w * .4, h * .3); for (let i = 0; i < 12; i++) { g.fillStyle = night ? '#4d3a17' : i % 2 ? '#3c5a2c' : '#2c4522'; g.beginPath(); g.ellipse(x + w * (.2 + random() * .6), y + h * (.45 + random() * .3), w * .1, h * .06, random() * 3, 0, 7); g.fill() } }
  if (night && v % 3 === 0) { const r = g.createRadialGradient(x + w * .5, y + h * .3, 2, x + w * .5, y + h * .3, w * .6); r.addColorStop(0, 'rgba(255,250,226,.95)'); r.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = r; g.fillRect(x, y, w, h) }
  if (!night) shade(g, x, y, w, h, [[0, 'rgba(0,0,0,.5)'], [.16, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0)']])
}
function windowPicture(style, v) {
  return (g, w, h, pass) => {
    const random = seeded(style * 40 + v + 9), [light, dark] = FRAMES[style], f = style === 2 ? 6 : 9
    glazing(g, 0, 0, w, h, pass, v, random)
    if (pass === 'night') g.globalCompositeOperation = 'multiply'
    const bar = (x, y, bw, bh) => { if (pass === 'gloss') return fill(g, gloss(.55), x, y, bw, bh); if (pass === 'night') return fill(g, '#000', x, y, bw, bh); fill(g, dark, x - 1, y - 1, bw + 2, bh + 2); fill(g, light, x, y, bw, bh); fill(g, 'rgba(255,255,255,.28)', x, y, bw > bh ? bw : 2, bw > bh ? 2 : bh) }
    bar(0, 0, w, f); bar(0, h - f, w, f); bar(0, 0, f, h); bar(w - f, 0, f, h)
    if (style !== 2 || v % 2) bar(w / 2 - f / 2, 0, f, h)
    if (style === 0 || style === 1) { bar(f, h * .34, w - f * 2, 4); if (style === 0) bar(f, h * .67, w - f * 2, 4) }
    if (style === 3) bar(f, h * .3, w - f * 2, 5)
    g.globalCompositeOperation = 'source-over'
  }
}
for (let s = 0; s < 4; s++) for (let v = 0; v < 8; v++) put(`win${s}${v}`, 0, v * 128, s * 160, 128, 160, windowPicture(s, v))

const doorPicture = (body, dark, kind) => (g, w, h, pass) => {
  if (pass === 'gloss') fill(g, gloss(.5), 0, 0, w, h)
  else if (pass === 'night') fill(g, '#000', 0, 0, w, h)
  else { shade(g, 0, 0, w, h, [[0, dark], [.1, body], [1, body]]); for (let i = 0; i < w; i += 4) fill(g, `rgba(0,0,0,${.03 + .05 * Math.abs(Math.sin(i * 1.7))})`, i, 0, 2, h) }
  const panel = (x, y, pw, ph) => { if (pass !== 'day') return; fill(g, dark, x, y, pw, ph); fill(g, body, x + 4, y + 4, pw - 8, ph - 8); fill(g, 'rgba(255,255,255,.14)', x + 4, y + ph - 7, pw - 8, 3) }
  const glass = (x, y, pw, ph, v) => { if (pass === 'day') fill(g, dark, x - 4, y - 4, pw + 8, ph + 8); glazing(g, x, y, pw, ph, pass, v, seeded(v + 3)) }
  if (kind === 'panel') { panel(18, 118, 40, 118); panel(70, 118, 40, 118); glass(18, 20, 92, 70, 0) }
  if (kind === 'plank') { if (pass === 'day') for (let i = 0; i < 6; i++) fill(g, dark, i * 21 + 4, 0, 3, h); glass(44, 34, 40, 54, 0) }
  if (kind === 'modern') { glass(84, 14, 22, 228, 0); if (pass === 'day') fill(g, '#c9c3b4', 66, 60, 6, 150) }
  if (kind === 'french') { glass(12, 12, 46, 160, 1); glass(70, 12, 46, 160, 0); panel(12, 184, 46, 62); panel(70, 184, 46, 62); if (pass === 'day') fill(g, dark, 62, 0, 3, h) }
  if (kind === 'slide') { glass(8, 8, 52, 240, 0); glass(68, 8, 52, 240, 2) }
  if (kind === 'roll' && pass === 'day') for (let i = 0; i < h; i += 32) { fill(g, dark, 0, i, w, 3); fill(g, 'rgba(255,255,255,.2)', 0, i + 3, w, 3) }
  if (pass === 'day' && kind !== 'modern' && kind !== 'roll' && kind !== 'slide') { fill(g, '#d8c27e', kind === 'french' ? 58 : 112, 136, 5, 14) }
}
;[['doorWood', '#6b4529', '#3b2515', 'panel'], ['doorGreen', '#2f5144', '#182c25', 'panel'], ['doorPlank', '#7d5a38', '#452e1a', 'plank'], ['doorModern', '#2c2f31', '#141617', 'modern'], ['french0', '#e6e2d8', '#a9a498', 'french'], ['french1', '#6e4b30', '#3d2817', 'french'], ['slide', '#33383b', '#1b1e20', 'slide'], ['roll', '#8d9296', '#565b5f', 'roll']]
  .forEach(([name, body, dark, kind], i) => put(name, 0, i * 128, 640, 128, 256, doorPicture(body, dark, kind)))

// Aircraft and tower glass share the last strip of the window layer.
put('cabin', 0, 0, 900, 512, 40, (g, w, h, pass) => { fill(g, pass === 'day' ? '#eef0f1' : pass === 'gloss' ? gloss(.3) : '#000', 0, 0, w, h); for (let i = 0; i < 16; i++) { g.fillStyle = pass === 'day' ? '#1c242b' : pass === 'gloss' ? gloss(.1) : i % 3 ? '#ffe2b0' : '#000'; g.beginPath(); g.roundRect(i * 32 + 9, 8, 14, 22, 7); g.fill() } })
put('dark', 0, 520, 900, 60, 60, (g, w, h, pass) => fill(g, pass === 'day' ? '#1a2128' : pass === 'gloss' ? gloss(.06) : '#000', 0, 0, w, h))
put('screen', 0, 590, 900, 120, 60, (g, w, h, pass) => { fill(g, pass === 'gloss' ? gloss(.2) : '#0b1a24', 0, 0, w, h); if (pass !== 'gloss') { for (let i = 0; i < 6; i++) fill(g, ['#5fd0ff', '#ffb648', '#7cf0a0'][i % 3], 8 + (i % 3) * 36, 10 + Math.floor(i / 3) * 24, 14 + i * 3, 5); g.strokeStyle = '#3fa0c8'; g.strokeRect(3, 3, w - 6, h - 6) } })

// ---- shop interiors: the back wall seen through the glass, 1024 px = 9 m ----
const SHOPS = {
  bakery: ['#c79a63', '#5b3a1f', (g, x, y, w, r) => { g.fillStyle = ['#b9763a', '#d49a55', '#8e5426', '#e2b877'][Math.floor(r() * 4)]; g.beginPath(); g.ellipse(x + w / 2, y - 8, w * .46, 9, 0, 0, 7); g.fill() }],
  fashion: ['#cfc8bd', '#3c3a3a', (g, x, y, w, r) => { g.fillStyle = ['#27374d', '#8b3a3a', '#d9d2c3', '#4e5b46', '#c08a4a', '#1f2022'][Math.floor(r() * 6)]; g.fillRect(x + 1, y - 40, w - 3, 40) }],
  books: ['#8a6b4a', '#4a321f', (g, x, y, w, r) => { for (let i = 0; i < w; i += 5) { g.fillStyle = `hsl(${r() * 360},${20 + r() * 40}%,${26 + r() * 40}%)`; const h = 24 + r() * 14; g.fillRect(x + i, y - h, 4, h) } }],
  market: ['#b8c0b4', '#42504a', (g, x, y, w, r) => { g.fillStyle = `hsl(${[8, 40, 95, 200, 28][Math.floor(r() * 5)]},62%,${40 + r() * 20}%)`; const h = 16 + r() * 18; g.fillRect(x + 1, y - h, w - 3, h); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x + 3, y - h * .6, w - 7, 5) }],
}
Object.entries(SHOPS).forEach(([name, [wall, wood, item]], row) => put(name, 1, 0, row * 256, 1024, 256, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, gloss(.75), 0, 0, w, h)
  const r = seeded(row * 7 + 2), night = pass === 'night'
  fill(g, wall, 0, 0, w, h)
  for (let bay = 0; bay < 4; bay++) {
    const x = bay * 256 + 14
    fill(g, wood, x, 46, 228, 176); fill(g, 'rgba(0,0,0,.35)', x + 6, 52, 216, 164)
    for (let s = 0; s < 3; s++) { const y = 100 + s * 54; for (let i = 0; i < 9; i++) if (r() > .1) item(g, x + 10 + i * 23, y, 22, r); fill(g, wood, x + 4, y, 220, 6); fill(g, 'rgba(255,240,210,.5)', x + 4, y, 220, 2) }
  }
  fill(g, 'rgba(0,0,0,.25)', 0, 236, w, 20)
  for (let i = 0; i < 6; i++) { const x = 85 + i * 171, l = g.createRadialGradient(x, 12, 4, x, 40, 190); l.addColorStop(0, night ? 'rgba(255,240,205,.95)' : 'rgba(255,236,200,.6)'); l.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = l; g.fillRect(x - 190, 0, 380, h) }
  shade(g, 0, 0, w, h, night ? [[0, 'rgba(255,190,110,.12)'], [1, 'rgba(60,24,0,.42)']] : [[0, 'rgba(10,14,20,.3)'], [1, 'rgba(10,14,20,.45)']])
}))

// ---- signs ----
const text = (g, str, x, y, size, font, colour, max) => { g.font = `${font.replace('$', `${size}px`)}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = colour; g.fillText(str, x, y, max) }
const SERIF = '600 $ Georgia, "Times New Roman", serif', SANS = '700 $ "Segoe UI", Arial, sans-serif', SCRIPT = 'italic 700 $ Georgia, serif', LIGHT = '400 $ "Segoe UI", Arial, sans-serif'
export const SHOP_SIGNS = [
  ['Bäckerei Huber', '#5a3216', '#f7dfae', SCRIPT, 'bakery'], ['CAFÉ EDELWEISS', '#1f3d33', '#f3ead2', SERIF, 'bakery'], ['Alpine Sport', '#a3261d', '#ffffff', SANS, 'fashion'], ['MARLOW BOOKS', '#22334a', '#f0e6cf', SERIF, 'books'],
  ['Apotheke', '#f1f1ec', '#1d7a43', SANS, 'market'], ['Boutique Clara', '#2b2a2c', '#e8cfa6', SCRIPT, 'fashion'], ['UHREN & SCHMUCK', '#16202b', '#d9bd7c', SERIF, 'fashion'], ['Marktladen', '#2f5d34', '#fbf3d8', SANS, 'market'],
  ['Pizzeria Lago', '#7c1f1b', '#fff0cf', SCRIPT, 'bakery'], ['BLUMEN ROSA', '#5c2944', '#ffe3ee', SERIF, 'market'], ['Käserei Vogel', '#6f5019', '#fff2c4', SERIF, 'market'], ['BANK MARLOW', '#25303a', '#e9edf0', SANS, 'books'],
  ['Foto Berger', '#1c1d1f', '#ffc93f', SANS, 'books'], ['Friseur Studio 9', '#e7e2da', '#27292b', LIGHT, 'fashion'], ['Gasthof Zum Hirsch', '#3d2a19', '#f3d99b', SERIF, 'bakery'], ['Eisdiele Gelato', '#ece2cf', '#b23a5a', SCRIPT, 'bakery'],
]
SHOP_SIGNS.forEach(([name, back, front, font], i) => put(`sign${i}`, 2, (i % 2) * 512, Math.floor(i / 2) * 84, 512, 84, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, gloss(.55), 0, 0, w, h)
  fill(g, back, 0, 0, w, h)
  if (pass === 'day') { shade(g, 0, 0, w, h, [[0, 'rgba(255,255,255,.12)'], [1, 'rgba(0,0,0,.16)']]); g.strokeStyle = front; g.globalAlpha = .55; g.lineWidth = 2; g.strokeRect(7, 7, w - 14, h - 14); g.globalAlpha = 1 } else fill(g, 'rgba(0,0,0,.55)', 0, 0, w, h)
  text(g, name, w / 2, h / 2 + 3, 50, font, front, w - 50)
}))
const board = (name, x, y, w, h, back, front, str, size, font = SANS, lit = false) => put(name, 2, x, y, w, h, (g, bw, bh, pass) => {
  if (pass === 'gloss') return fill(g, gloss(.5), 0, 0, bw, bh)
  fill(g, pass === 'night' && !lit ? '#000' : back, 0, 0, bw, bh); str.split('\n').forEach((line, i, all) => text(g, line, bw / 2, bh * (i + .5) / all.length + 2, size, font, front, bw - 16))
})
board('hotel', 0, 680, 512, 84, '#1b2530', '#ffe2a6', 'GRAND HOTEL MARLOW', 44, SERIF)
board('terminal', 512, 680, 512, 84, '#20313d', '#ffffff', 'VALLEY AIRFIELD', 52, SANS)
board('fuel', 0, 768, 512, 84, '#c3261f', '#ffffff', 'ALPINA  Tankstelle', 50, SANS, true)
board('diner', 512, 768, 512, 84, '#143a3f', '#ffd873', 'Panorama Rasthof', 52, SCRIPT, true)
board('garage', 0, 856, 512, 84, '#17191b', '#f4f1ea', 'PRIVATE COLLECTION', 40, LIGHT)
board('hotelTall', 512, 856, 84, 168, '#1b2530', '#ffe2a6', 'H\nO\nT\nE\nL', 30, SERIF, true)
board('parking', 600, 856, 84, 84, '#1f5fb0', '#ffffff', 'P', 68)
board('gateNo', 688, 856, 84, 84, '#26282a', '#e8e2d4', '27', 50, LIGHT, true)
board('hangar1', 776, 856, 84, 84, '#e9ebea', '#25323b', '1', 70)
board('hangar2', 864, 856, 84, 84, '#e9ebea', '#25323b', '2', 70)
board('fuelTruck', 0, 944, 256, 60, '#e8e8e4', '#b3261e', 'JET A-1', 42)
board('airline', 260, 944, 248, 60, '#f0f1f2', '#17406b', 'ALPINE AIR', 40, SANS)
put('zebra', 2, 600, 944, 76, 76, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, gloss(.4), 0, 0, w, h)
  fill(g, '#1f5fb0', 0, 0, w, h); if (pass === 'night') fill(g, 'rgba(0,0,0,.6)', 0, 0, w, h)
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w / 2, 8); g.lineTo(w - 7, h - 9); g.lineTo(7, h - 9); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(w / 2, 32, 5, 0, 7); g.fill(); fill(g, '#111', w / 2 - 4, 38, 8, 14); fill(g, '#111', w / 2 - 9, 52, 7, 11); fill(g, '#111', w / 2 + 3, 52, 7, 11)
})
put('cross', 2, 684, 944, 76, 76, (g, w, h, pass) => { fill(g, pass === 'gloss' ? gloss(.4) : pass === 'day' ? '#0f3f24' : '#03120a', 0, 0, w, h); if (pass !== 'gloss') { fill(g, '#39e07f', w * .36, 8, w * .28, h - 16); fill(g, '#39e07f', 8, h * .36, w - 16, h * .28) } })

// ---- odds and ends ----
put('pegboard', 3, 0, 0, 512, 192, (g, w, h, pass) => {
  if (pass !== 'day') return fill(g, pass === 'gloss' ? gloss(.6) : '#000', 0, 0, w, h)
  fill(g, '#2a2d30', 0, 0, w, h); g.fillStyle = '#16181a'; for (let x = 8; x < w; x += 12) for (let y = 8; y < h; y += 12) g.fillRect(x, y, 3, 3)
  const r = seeded(5), steel = ['#c9ced2', '#aeb5ba', '#dfe3e6']
  for (let i = 0; i < 13; i++) { const x = 20 + i * 16, l = 46 + i * 4; g.fillStyle = steel[i % 3]; g.fillRect(x, 18, 6, l); g.beginPath(); g.arc(x + 3, 18, 7, 0, 7); g.arc(x + 3, 18 + l, 6, 0, 7); g.fill(); g.fillStyle = '#2a2d30'; g.beginPath(); g.arc(x + 3, 15, 3.4, 0, 7); g.fill() }
  for (let i = 0; i < 9; i++) { const x = 250 + i * 17; g.fillStyle = ['#c22b22', '#e0a526', '#2769a8'][i % 3]; g.fillRect(x, 20, 9, 30); g.fillStyle = steel[0]; g.fillRect(x + 3, 50, 3, 30 + r() * 26) }
  g.strokeStyle = '#d8dcdf'; g.lineWidth = 7; g.beginPath(); g.moveTo(420, 30); g.lineTo(496, 30); g.stroke(); fill(g, '#3a3d40', 412, 20, 18, 26); fill(g, '#b88148', 440, 60, 8, 70); fill(g, '#9ba1a6', 424, 52, 42, 18)
  for (let i = 0; i < 4; i++) { g.strokeStyle = ['#e7b32a', '#202224', '#c22b22', '#5b6166'][i]; g.lineWidth = 7; g.beginPath(); g.arc(280 + i * 44, 146, 17, 0, 7); g.stroke() }
  fill(g, '#c22b22', 20, 134, 90, 40); fill(g, '#17191a', 40, 126, 50, 8); fill(g, '#d9dde0', 58, 148, 14, 8); fill(g, '#dfa31f', 128, 140, 88, 34); fill(g, '#17191a', 128, 150, 88, 4)
})
put('cabinet', 3, 0, 196, 512, 160, (g, w, h, pass) => {
  if (pass !== 'day') return fill(g, pass === 'gloss' ? gloss(.34) : '#000', 0, 0, w, h)
  for (let i = 0; i < 4; i++) { const x = i * 128, drawers = i % 2 ? 5 : 2; shade(g, x, 0, 128, h, [[0, '#a3221c'], [1, '#7d1713']]); fill(g, '#220606', x, 0, 3, h); for (let d = 0; d < drawers; d++) { const y = 6 + d * (h - 10) / drawers; g.strokeStyle = 'rgba(20,0,0,.75)'; g.lineWidth = 2; g.strokeRect(x + 7, y, 114, (h - 10) / drawers - 5); fill(g, '#cfd4d7', x + 14, y + 5, 100, 5); fill(g, 'rgba(0,0,0,.4)', x + 14, y + 10, 100, 2) } }
})
put('map', 3, 516, 0, 508, 256, (g, w, h, pass) => {
  if (pass !== 'day') return fill(g, pass === 'gloss' ? gloss(.3) : '#000', 0, 0, w, h)
  shade(g, 0, 0, w, h, [[0, '#a9c4d6'], [.36, '#dfe7e6'], [.4, '#7f9468'], [1, '#5c7549']])
  const ridge = (y0, a, c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 - Math.abs(Math.sin(x * .013 * k + k)) * a - Math.abs(Math.sin(x * .041 * k)) * a * .35); g.lineTo(w, h); g.fill() }
  ridge(118, 70, '#8fa0ac', 1); ridge(140, 46, '#66786f', 1.7); ridge(170, 22, '#4f6a45', 2.6)
  g.fillStyle = '#4d87a6'; g.beginPath(); g.ellipse(150, 208, 84, 20, 0, 0, 7); g.fill(); g.strokeStyle = '#f4efdf'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 236); g.bezierCurveTo(200, 160, 300, 250, w, 190); g.stroke()
  fill(g, '#20352c', 0, 0, w, 34); text(g, 'COL DE LA MORT   1 849 m', w / 2, 18, 22, SANS, '#f6f0dc')
  ;[[70, 66, 'Gross Zahn'], [250, 52, 'Mont Aigu'], [420, 74, 'Kreuzspitz']].forEach(([x, y, s]) => text(g, s, x, y, 15, LIGHT, '#15232b'))
  text(g, 'Mirror Lake', 150, 210, 14, SCRIPT, '#ffffff'); text(g, 'Marlow', 392, 218, 15, LIGHT, '#ffffff')
})
put('clock', 3, 516, 260, 128, 128, (g, w, h, pass) => {
  fill(g, pass === 'gloss' ? gloss(.5) : pass === 'day' ? '#2d3338' : '#000', 0, 0, w, h); if (pass === 'gloss') return
  g.fillStyle = pass === 'day' ? '#f3ecd9' : '#ffe9b8'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill(); g.fillStyle = '#1c1c1c'
  for (let i = 0; i < 12; i++) { g.save(); g.translate(64, 64); g.rotate(i * Math.PI / 6); g.fillRect(-3, -54, 6, i % 3 ? 9 : 16); g.restore() }
  g.save(); g.translate(64, 64); g.rotate(-1.05); g.fillRect(-4, -32, 8, 38); g.rotate(2.35); g.fillRect(-2.5, -48, 5, 56); g.restore()
})
put('pump', 3, 648, 260, 96, 192, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, gloss(.4), 0, 0, w, h)
  fill(g, pass === 'day' ? '#eceeec' : '#000', 0, 0, w, h); fill(g, pass === 'day' ? '#c3261f' : '#5a0f0b', 0, 0, w, 26); text(g, 'ALPINA', w / 2, 14, 18, SANS, '#fff'); fill(g, '#0e1a16', 10, 36, 76, 46); text(g, '42.80', w / 2, 50, 18, SANS, '#7cf0a0'); text(g, '1.89', w / 2, 70, 15, SANS, '#7cf0a0')
  if (pass === 'day') ['#2a2d2f', '#2c8a46', '#d8a11f'].forEach((c, i) => { fill(g, c, 10 + i * 27, 92, 22, 32); fill(g, '#1b1d1e', 14 + i * 27, 128, 14, 34) })
})
put('prices', 3, 748, 260, 96, 256, (g, w, h, pass) => {
  if (pass === 'gloss') return fill(g, gloss(.4), 0, 0, w, h)
  fill(g, '#16191b', 0, 0, w, h); fill(g, '#c3261f', 0, 0, w, 66); text(g, 'ALPINA', w / 2, 34, 23, SANS, '#fff'); ['1.89', '1.97', '1.82'].forEach((p, i) => { text(g, ['SUPER', 'PLUS', 'DIESEL'][i], w / 2, 84 + i * 60, 14, SANS, '#cfd4d6'); text(g, p, w / 2, 108 + i * 60, 32, SANS, '#ffcf4a') })
})
const art = (name, x, y, w, h, paint) => put(name, 3, x, y, w, h, (g, bw, bh, pass) => { if (pass !== 'day') return fill(g, pass === 'gloss' ? gloss(.6) : '#000', 0, 0, bw, bh); paint(g, bw, bh) })
art('art0', 0, 360, 256, 128, (g, w, h) => { fill(g, '#e9e2d2', 0, 0, w, h); g.strokeStyle = '#1b1d1f'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(18, 92); g.bezierCurveTo(40, 66, 66, 68, 92, 60); g.bezierCurveTo(118, 34, 158, 34, 182, 58); g.bezierCurveTo(212, 62, 236, 70, 240, 92); g.stroke(); g.lineWidth = 6; for (const x of [66, 196]) { g.beginPath(); g.arc(x, 94, 17, 0, 7); g.stroke() } fill(g, '#b9261c', 104, 88, 64, 6) })
art('art1', 260, 360, 120, 128, (g, w, h) => { shade(g, 0, 0, w, h, [[0, '#e7a15a'], [.5, '#c4553c'], [1, '#28334a']]); g.fillStyle = '#f7e2b8'; g.beginPath(); g.arc(62, 48, 22, 0, 7); g.fill(); g.fillStyle = '#1b2436'; g.beginPath(); g.moveTo(0, 128); g.lineTo(0, 84); g.lineTo(36, 58); g.lineTo(64, 92); g.lineTo(88, 66); g.lineTo(120, 96); g.lineTo(120, 128); g.fill() })
art('books', 384, 360, 128, 128, (g, w, h) => { fill(g, '#3b2819', 0, 0, w, h); const r = seeded(8); for (let s = 0; s < 4; s++) for (let x = 4; x < w - 8;) { const b = 4 + r() * 6, t = 18 + r() * 8; fill(g, `hsl(${r() * 60 + (r() > .7 ? 180 : 10)},${15 + r() * 35}%,${28 + r() * 42}%)`, x, s * 32 + 28 - t, b, t); x += b + (r() > .9 ? 9 : 1) } })
art('poster0', 516, 392, 60, 90, (g, w, h) => { shade(g, 0, 0, w, h, [[0, '#8fc3dc'], [.6, '#f0e2c0'], [1, '#d9672e']]); g.fillStyle = '#28445a'; g.beginPath(); g.moveTo(0, 66); g.lineTo(26, 24); g.lineTo(60, 66); g.fill(); text(g, 'MARLOW', w / 2, 78, 13, SANS, '#fff') })
art('poster1', 580, 392, 60, 90, (g, w, h) => { fill(g, '#22303b', 0, 0, w, h); g.fillStyle = '#e2b04a'; g.beginPath(); g.arc(30, 36, 18, 0, 7); g.fill(); text(g, 'JAZZ', w / 2, 72, 18, SANS, '#f3ead2') })
put('runwayNo', 3, 0, 492, 400, 128, (g, w, h, pass) => { fill(g, pass === 'gloss' ? gloss(.7) : '#000', 0, 0, w, h); if (pass !== 'gloss') text(g, '09  27', w / 2, 66, 110, SANS, '#fff') })
put('traffic', 3, 404, 492, 48, 128, (g, w, h, pass) => { fill(g, pass === 'gloss' ? gloss(.5) : pass === 'day' ? '#15181a' : '#000', 0, 0, w, h); if (pass === 'gloss') return; ['#5e1512', '#ffb13d', '#0f3d22'].forEach((c, i) => { g.fillStyle = pass === 'night' && i !== 1 ? '#000' : c; g.beginPath(); g.arc(24, 24 + i * 40, 14, 0, 7); g.fill() }) })
export const ATLAS_LAYERS = 4

/** Returns { size, count, colour, glow, glowSize } as byte arrays, rows bottom to top. */
export function paintAtlas() {
  const G = S / 2, colour = new Uint8Array(S * S * 4 * ATLAS_LAYERS), glow = new Uint8Array(G * G * 4 * ATLAS_LAYERS)
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true }) }
  const day = make(), night = make(), rough = make(), small = document.createElement('canvas'); small.width = small.height = G
  const smallG = small.getContext('2d', { willReadFrequently: true })
  for (let layer = 0; layer < ATLAS_LAYERS; layer++) {
    for (const [g, pass, base] of [[day, 'day', '#777'], [night, 'night', '#000'], [rough, 'gloss', gloss(.6)]]) {
      g.fillStyle = base; g.fillRect(0, 0, S, S)
      for (const job of JOBS) if (job.layer === layer) { g.save(); g.beginPath(); g.rect(job.x, job.y, job.w, job.h); g.clip(); g.translate(job.x, job.y); job.paint(g, job.w, job.h, pass); g.restore() }
    }
    const a = day.getImageData(0, 0, S, S).data, r = rough.getImageData(0, 0, S, S).data, row = S * 4, base = layer * S * row
    for (let y = 0; y < S; y++) {
      const from = (S - 1 - y) * row, to = base + y * row
      for (let x = 0; x < row; x += 4) { colour[to + x] = a[from + x]; colour[to + x + 1] = a[from + x + 1]; colour[to + x + 2] = a[from + x + 2]; colour[to + x + 3] = r[from + x] }
    }
    smallG.drawImage(night.canvas, 0, 0, G, G)
    const n = smallG.getImageData(0, 0, G, G).data
    for (let y = 0; y < G; y++) glow.set(n.subarray((G - 1 - y) * G * 4, (G - y) * G * 4), layer * G * G * 4 + y * G * 4)
  }
  return { size: S, glowSize: G, count: ATLAS_LAYERS, colour, glow }
}
