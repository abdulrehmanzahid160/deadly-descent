// What the war room screens show: a big map with missile tracks, two smaller panels, and the drone picture of the target.
import * as THREE from 'three'
import { seeded, fbm, clamp, smoothstep } from '../core/noise.js'
import { ALERTS, COUNTRY, TARGETS } from './country.js'
import { createCloud } from './blast.js'

const W = 1536, H = 576, K = .74 // Pixels per kilometre.
const px = x => 470 + x * K, py = z => 345 + z * K
const CYAN = '#6fe0f5', DIM = '#1d5a70', AMBER = '#ffb347', RED = '#ff4a38', GREEN = '#54f0a0'

/** Ragged outline round a centre, always the same for the same seed. */
function land(seed, cx, cz, rx, rz) { const out = []; for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, k = .78 + .55 * (fbm(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6 - seed, 4) + .3); out.push([px(cx + Math.cos(a) * rx * k), py(cz + Math.sin(a) * rz * k)]) } return out }
const LANDS = [
  { name: COUNTRY.toUpperCase(), points: land(3.1, -60, 20, 330, 250), fill: '#0d3240', line: '#48c9e6', at: [-250, 130] },
  { name: 'KORVATH', points: land(8.7, 760, -40, 320, 330), fill: '#33181a', line: '#d8604c', at: [880, 110] },
  { name: '', points: land(5.4, -330, -430, 210, 90), fill: '#10262f', line: '#3f7f92', at: [0, 0] },
  { name: '', points: land(12.2, 400, 210, 130, 90), fill: '#2b2a1c', line: '#a3935a', at: [0, 0] },
]
const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function createScreens() {
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), t } }
  const main = make(W, H), left = make(512, 288), right = make(512, 288), back = make(W, H)
  const screen = map => new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5) })
  const materials = { main: screen(main.t), left: screen(left.t), right: screen(right.t) }

  // The part of the map that never changes.
  { const { g } = back, sea = g.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * .6); sea.addColorStop(0, '#071a24'); sea.addColorStop(1, '#02080d'); g.fillStyle = sea; g.fillRect(0, 0, W, H)
    g.lineWidth = 1; g.strokeStyle = '#0d2b38'; for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() } for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
    for (const { points, fill, line, name, at } of LANDS) { g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = 2.5; g.stroke(); if (name) { g.font = '600 24px "Segoe UI", sans-serif'; g.fillStyle = line; g.globalAlpha = .55; g.letterSpacing = '7px'; g.fillText(name, px(at[0]), py(at[1])); g.globalAlpha = 1; g.letterSpacing = '0px' } } }

  const text = (g, s, x, y, size, color, align = 'left', weight = 600) => { g.font = `${weight} ${size}px "Segoe UI", sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); g.textAlign = 'left' }
  function arcPoint(target, u, scale) { const x = px(target.x) * u + px(0) * (1 - u), y = py(target.z) * u + py(0) * (1 - u); return [x, y - Math.sin(Math.PI * u) * scale] }
  /** An attack: every missile with its way, the interceptors that climb to meet them, and what is left. */
  function drawRaid(g, time, raid, reach, { tracks, t: now }) {
    const place = (k, u) => { const x0 = px(k.from.x), y0 = py(k.from.z), x1 = px(k.to.x), y1 = py(k.to.z), high = 50 + Math.hypot(x1 - x0, y1 - y0) * .2; return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - Math.sin(Math.PI * u) * high] }
    for (const k of tracks) {
      const [ex, ey] = place(k, 1), safe = !k.worth, color = safe ? '#9fb4bb' : k.status === 'hit' ? RED : AMBER
      g.strokeStyle = g.fillStyle = color; g.lineWidth = 2; g.strokeRect(ex - 6, ey - 6, 12, 12); if (k.status === 'hit') { g.beginPath(); g.arc(ex, ey, 9 + Math.min(1, now - k.ended) * 14, 0, 7); g.fillStyle = safe ? 'rgba(160,180,187,.4)' : 'rgba(255,90,60,.55)'; g.fill() }
      if (k.status === 'waiting') continue
      g.setLineDash([5, 8]); g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); for (let i = 0; i <= 30; i++) g.lineTo(...place(k, i / 30)); g.stroke(); g.setLineDash([])
      const u = k.u, tail = Math.max(0, u - .3), [x, y] = place(k, u)
      g.strokeStyle = safe ? '#9fb4bb' : RED; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 16; i++) g.lineTo(...place(k, tail + (u - tail) * i / 16)); g.stroke()
      if (k.ended) { if (k.status === 'down') { const s = 8 + Math.min(1, (now - k.ended) * 2) * 9; g.strokeStyle = GREEN; g.lineWidth = 4; g.beginPath(); g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); g.stroke() } continue }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 7 + Math.sin(time * 18 + k.id) * 1.5, 0, 7); g.fill()
      if (k.status === 'locked') { const w = clamp((now - k.shot) / reach, 0, 1), [mx, my] = place(k, Math.min(1, u + (1 - w) * reach / k.flight)), cx = px(0), cy = py(0); g.strokeStyle = GREEN; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (mx - cx) * w, cy + (my - cy) * w); g.stroke(); g.beginPath(); g.arc(x, y, 20, 0, 7); g.stroke() }
      text(g, String(k.id), x + 14, y - 12, 26, '#fff', 'left', 700)
    }
    const lit = time % 1 < .55
    if (raid.phase === 'warning') { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H / 2 - 120, W, 240); text(g, raid.drill ? 'PRACTICE DRILL' : 'MISSILE WARNING', W / 2, H / 2 - 34, 70, lit ? RED : '#fff', 'center', 700); text(g, `FIRST LAUNCH IN ${raid.left} S`, W / 2, H / 2 + 50, 44, AMBER, 'center') }
    if (raid.result) { g.fillStyle = 'rgba(2,10,15,.88)'; g.fillRect(W - 700, H - 200, 680, 180); g.strokeStyle = raid.hit ? AMBER : GREEN; g.lineWidth = 2; g.strokeRect(W - 700, H - 200, 680, 180); raid.result.forEach((line, i) => text(g, line, W - 676, H - 156 + i * 42, i ? 22 : 32, i ? '#d5eef5' : raid.hit ? AMBER : GREEN, 'left', i ? 500 : 700)) }
    return { title: raid.drill ? 'MISSILE DEFENCE  /  DRILL' : 'MISSILE DEFENCE  /  UNDER ATTACK', tag: `INTERCEPTORS ${raid.stock}` }
  }
  function drawMap({ time, target, flight, result, rings, title, real, left: seconds, big, alarm, raid, reach, state: fight }) {
    const { g } = main; g.drawImage(back.c, 0, 0)
    const sweep = (time * .18 % 1) * W, shade = g.createLinearGradient(sweep - 160, 0, sweep, 0); shade.addColorStop(0, 'rgba(90,220,250,0)'); shade.addColorStop(1, 'rgba(90,220,250,.09)'); g.fillStyle = shade; g.fillRect(sweep - 160, 0, 160, H)
    for (const t of TARGETS) {
      const x = px(t.x), y = py(t.z), on = target?.id === t.id, color = t.kind === 'Own city' ? CYAN : t.kind === 'Test site' ? AMBER : RED, s = on ? 13 + Math.sin(time * 6) * 3 : 7
      g.strokeStyle = g.fillStyle = color; g.lineWidth = on ? 3 : 2
      if (t.kind === 'Own city') { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill() } else if (t.kind === 'Test site') { g.beginPath(); g.arc(x, y, s, 0, 7); g.moveTo(x - s - 5, y); g.lineTo(x + s + 5, y); g.moveTo(x, y - s - 5); g.lineTo(x, y + s + 5); g.stroke() } else { g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); if (on) g.stroke(); else g.fill() }
      if (!raid || t.kind !== 'Test site') text(g, t.name, x + 15, y + (t.id === 'town' ? 27 : -9), 23, color)
    }
    const defence = raid ? drawRaid(g, time, raid, reach, fight) : null; if (defence) { title = defence.title; real = !raid.drill && raid.phase !== 'over' }
    if (target && rings) {
      const x = px(target.x), y = py(target.z), k = clamp((time - rings.from) / 1.6, 0, 1)
      rings.list.forEach((ring, i) => { const r = Math.max(5, (14 + i * 22) * rings.size) * smoothstep(0, 1, k * (1 + (2 - i) * .3)); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = ['rgba(255,240,200,.75)', 'rgba(255,110,50,.4)', 'rgba(255,180,70,.18)'][i]; g.fill(); g.strokeStyle = AMBER; g.lineWidth = 1.5; g.stroke() })
    }
    if (target && flight > 0) {
      const high = 60 + Math.hypot(px(target.x) - px(0), py(target.z) - py(0)) * .26
      g.setLineDash([7, 7]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= 40; i++) g.lineTo(...arcPoint(target, i / 40, high)); g.stroke(); g.setLineDash([])
      g.strokeStyle = real ? RED : GREEN; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 40; i++) g.lineTo(...arcPoint(target, i / 40 * Math.min(1, flight), high)); g.stroke()
      if (flight < 1) { const [x, y] = arcPoint(target, flight, high); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 7 + Math.sin(time * 20) * 1.5, 0, 7); g.fill(); text(g, `IMPACT IN ${clock(seconds)}`, x + 16, y - 12, 22, '#fff', x > W - 260 ? 'right' : 'left') }
    }
    g.fillStyle = 'rgba(2,10,15,.8)'; g.fillRect(0, 0, W, 46); text(g, title || `STRATEGIC MAP  /  ${COUNTRY.toUpperCase()}`, 22, 32, 24, real ? RED : CYAN); text(g, defence ? defence.tag : real ? 'LIVE' : flight !== undefined ? 'SIMULATION' : 'ALL SYSTEMS READY', W - 22, 32, 22, real ? RED : GREEN, 'right')
    if (big) { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H / 2 - 150, W, 290); text(g, big.top, W / 2, H / 2 - 86, 36, AMBER, 'center'); text(g, big.main, W / 2, H / 2 + 78, 178, alarm && time % 1 < .5 ? '#fff' : RED, 'center', 700); text(g, big.under, W / 2, H / 2 + 124, 28, '#fff', 'center') }
    if (result) { g.fillStyle = 'rgba(2,10,15,.86)'; g.fillRect(W - 760, H - 226, 740, 206); g.strokeStyle = real ? RED : GREEN; g.lineWidth = 2; g.strokeRect(W - 760, H - 226, 740, 206); result.forEach((line, i) => text(g, line, W - 736, H - 190 + i * 34, i ? 20 : 25, i ? '#d5eef5' : real ? RED : GREEN, 'left', i ? 500 : 700)) }
    g.fillStyle = 'rgba(0,0,0,.14)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1)
    main.t.needsUpdate = true
  }
  function drawSides({ time, country, hours, rates }) {
    const { state } = country, panel = ({ g, t }, title, rows) => {
      g.fillStyle = '#03090d'; g.fillRect(0, 0, 512, 288); g.strokeStyle = DIM; g.lineWidth = 2; g.strokeRect(6, 6, 500, 276); text(g, title, 24, 42, 27, CYAN)
      rows.forEach(([name, value, share, color], i) => { const y = 82 + i * 41; text(g, name, 24, y, 24, '#c4e2ea', 'left', 500); text(g, value, 488, y, 25, color || '#fff', 'right'); if (share !== undefined) { g.fillStyle = '#0f2a35'; g.fillRect(24, y + 9, 464, 7); g.fillStyle = color || CYAN; g.fillRect(24, y + 9, 464 * clamp(share, 0, 1), 7) } }); t.needsUpdate = true
    }
    const { income, spending } = rates
    panel(left, 'THE COUNTRY', [['Treasury', `$${Math.round(state.treasury)}M`, state.treasury / 2000, state.treasury < 0 ? RED : GREEN], ['Each hour', `${income - spending >= 0 ? '+' : '−'}$${Math.abs(Math.round(income - spending))}M`, undefined, income >= spending ? GREEN : RED], ['Mood of the people', `${Math.round(state.mood)}%`, state.mood / 100, state.mood < 35 ? RED : state.mood < 55 ? AMBER : GREEN], ['Tension with Korvath', `${Math.round(state.tension)}%`, state.tension / 100, state.tension > 65 ? RED : AMBER], ['Alert', ALERTS[state.alert], undefined, [GREEN, AMBER, RED][state.alert]]])
    const h = Math.floor(hours), m = Math.floor(hours % 1 * 60), at = shift => `${String((h + shift) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    panel(right, 'MISSILE FORCE', [['Whitecrown', at(0)], ['Korvath', at(3)], ...Array.from({ length: 4 }, (_, i) => i < 2 ? [`Silo ${i * 2 + 1} and ${i * 2 + 2}`, [0, 1].map(k => i * 2 + k < state.missiles ? 'READY' : 'EMPTY').join('  '), undefined, i * 2 < state.missiles ? GREEN : AMBER] : null).filter(Boolean), ['Radar', time % 2 < 1.7 ? 'SCANNING' : '', undefined, GREEN]])
  }

  // ---- The drone picture: a small landscape of its own, drawn into the big screen. ----
  const target = new THREE.WebGLRenderTarget(1024, 384, { type: THREE.HalfFloatType, samples: 2 }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, W / H, 5, 30000)
  const sun = new THREE.DirectionalLight(0xffe9cc, 3.6), sky = new THREE.HemisphereLight(0xa9c4e6, 0x5a4a3a, .75), flash = new THREE.AmbientLight(0xfff0d8, 0); sun.position.set(-900, 800, 500); scene.add(sun, sky, flash)
  const cloud = createCloud({ size: 1500, count: 2600 }); scene.add(cloud.object); cloud.uniforms.uScale.value = 384 / (2 * Math.tan(16 * Math.PI / 180))
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), things = new THREE.MeshStandardMaterial({ color: 0xa7a59b, roughness: .9 }), darkThings = new THREE.MeshStandardMaterial({ color: 0x3b3f3e, roughness: .9 }), marks = new THREE.MeshBasicMaterial({ color: 0xe8e4d6 })
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }), wave = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 96), ringMaterial); wave.rotation.x = -Math.PI / 2; wave.position.y = 6; scene.add(wave)
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); scene.add(ball)
  const streak = new THREE.Mesh(new THREE.CylinderGeometry(3, 9, 900, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.2, 3), transparent: true, opacity: .85, depthWrite: false })); streak.geometry.translate(0, 450, 0); streak.rotation.z = .35; scene.add(streak)
  let site = null, siteId = ''
  function buildSite(kind, id) {
    if (siteId === id) return
    siteId = id; if (site) { scene.remove(site); site.traverse(n => n.geometry?.dispose()) }
    site = new THREE.Group(); scene.add(site)
    let n = 7; for (const c of id) n = n * 31 + c.charCodeAt(0) | 0
    const r = seeded(Math.abs(n)), plane = new THREE.PlaneGeometry(16000, 16000, 110, 110); plane.rotateX(-Math.PI / 2)
    const p = plane.attributes.position, colors = new Float32Array(p.count * 3), icy = id === 'ice-range', dry = id === 'dry-sea', c = new THREE.Color()
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), h = fbm(x / 1900 + 5, z / 1900, 4) * 620 * smoothstep(900, 4200, d) + fbm(x / 240, z / 240, 3) * 12; p.setY(i, h - 2); const k = fbm(x / 420, z / 420, 3) * .5 + .5; if (icy) c.setRGB(.72 + k * .16, .78 + k * .14, .84 + k * .12); else if (dry) c.setRGB(.52 + k * .2, .41 + k * .17, .27 + k * .12); else c.setRGB(.24 + k * .12, .25 + k * .1, .17 + k * .07); colors.set([c.r, c.g, c.b], i * 3) }
    plane.setAttribute('color', new THREE.BufferAttribute(colors, 3)); plane.computeVertexNormals(); site.add(new THREE.Mesh(plane, ground))
    const box = (m, x, z, sx, sy, sz, turn = 0) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); mesh.position.set(x, sy / 2, z); mesh.rotation.y = turn; site.add(mesh) }
    if (kind === 'Test site') {
      for (let i = 1; i < 5; i++) { const ring = new THREE.Mesh(new THREE.RingGeometry(i * 95 - 8, i * 95, 64), marks); ring.rotation.x = -Math.PI / 2; ring.position.y = 5; site.add(ring) }
      for (let i = 0; i < 2; i++) { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(i ? 10 : 860, i ? 860 : 10), marks); mesh.rotation.x = -Math.PI / 2; mesh.position.y = 5; site.add(mesh) }
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; box(things, Math.cos(a) * 520, Math.sin(a) * 520, 14, 60, 14) } box(darkThings, 700, 420, 90, 26, 40, .4)
    } else {
      box(darkThings, 0, 60, 1500, 3, 60, .2); box(darkThings, 100, -80, 900, 3, 26, .2); for (let i = 0; i < 9; i++) box(marks, -560 + i * 138, 60 - (-560 + i * 138) * .2, 60, 5, 5, .2)
      for (let i = 0; i < 7; i++) { const hangar = new THREE.Mesh(new THREE.CylinderGeometry(34, 34, 90, 18, 1, false, 0, Math.PI), things); hangar.rotation.set(Math.PI / 2, 0, Math.PI / 2 + .2); hangar.position.set(-330 + i * 100, 0, -190 - (i * 100 - 330) * .2); site.add(hangar) }
      for (let i = 0; i < 26; i++) box(i % 4 ? things : darkThings, -420 + r() * 900, 190 + r() * 330, 26 + r() * 50, 12 + r() * 18, 22 + r() * 34, .2)
      for (let i = 0; i < 3; i++) { const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 20, 12), new THREE.MeshStandardMaterial({ color: 0xe8ebec, roughness: .5 })); dome.position.set(420 + i * 85, 26, -260 + i * 30); site.add(dome) }
      if (id === 'korvath-port') { const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 3600), new THREE.MeshStandardMaterial({ color: 0x16323c, roughness: .15 })); water.rotation.x = -Math.PI / 2; water.position.set(0, 4, 2420); site.add(water); for (let i = 0; i < 4; i++) { box(darkThings, -420 + i * 280, 760, 40, 14, 280); box(things, -480 + i * 280, 780, 26, 26, 170) } }
      if (id === 'korvath-missile') for (let i = 0; i < 6; i++) { const lid = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 8, 24), darkThings); lid.position.set(-300 + i * 120, 4, 330 + (i % 2) * 90); site.add(lid) }
    }
  }
  /** t: seconds from the moment the picture starts; the flash comes at FLASH. */
  function renderDrone(renderer, t, kt) {
    const after = t - FLASH, angle = .5 + t * .014, far = 3300, night = false
    camera.position.set(Math.sin(angle) * far, 1050 + t * 12, Math.cos(angle) * far); camera.lookAt(0, 90 + 330 * smoothstep(0, 9, after), 0)
    if (after > 0) { const k = Math.exp(-after * 1.1) * 14; camera.position.x += Math.sin(t * 61) * k; camera.position.y += Math.sin(t * 77) * k }
    const size = .75 + .25 * Math.cbrt(kt / 800); cloud.object.scale.setScalar(size); cloud.object.visible = after > 0; cloud.uniforms.uTime.value = Math.max(0, after)
    streak.visible = after < 0 && after > -.55; streak.position.set(-after * 5200 * .35, -after * 5200, 0)
    const bright = after < 0 ? 0 : Math.exp(-after * 1.15); flash.intensity = bright * 26
    ball.visible = after > 0 && after < 2.6; ball.material.opacity = clamp((2.6 - after) / 1.6, 0, 1); ball.scale.setScalar(20 + 170 * size * (1 - Math.exp(-after * 2.2))); ball.position.y = 40 + Math.max(0, after) * 46; ball.material.color.setRGB(9, 6.5, 3.6).multiplyScalar(Math.exp(-Math.max(0, after) * .75))
    wave.visible = after > .1 && after < 6; wave.scale.setScalar(60 + after * 620); ringMaterial.opacity = .5 * Math.exp(-after * .7)
    scene.background = new THREE.Color(.27, .4, .58).multiplyScalar(night ? .1 : 1).lerp(new THREE.Color(12, 10.5, 8), clamp(bright * 1.4 - .25, 0, 1)); scene.fog = new THREE.Fog(scene.background, 5200, 17000)
    if (site) site.children.forEach((node, i) => { if (i) node.visible = after < .6 || Math.hypot(node.position.x, node.position.z) > 760 * size })
    const old = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = shadows
  }
  return {
    materials, drawMap, drawSides, buildSite, renderDrone,
    /** 'map' or 'drone' on the big screen. */
    show(kind) { const map = kind === 'drone' ? target.texture : main.t; if (materials.main.map !== map) { materials.main.map = map; materials.main.color.setScalar(kind === 'drone' ? 1.1 : 1.5) } },
    destroy() { for (const item of [main, left, right, back]) item.t.dispose(); for (const m of Object.values(materials)) m.dispose(); target.dispose(); cloud.dispose(); if (site) site.traverse(n => n.geometry?.dispose()); for (const m of [ground, things, darkThings, marks, ringMaterial, ball.material, streak.material]) m.dispose() },
  }
}
export const FLASH = 3.2
