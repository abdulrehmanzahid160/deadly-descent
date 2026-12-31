// Air battles against Korvath's jets: finding them, locking on, missiles both ways, flares. Pilots always get out by parachute.
import * as THREE from 'three'
import { clamp, wrapAngle } from '../core/noise.js'
import { createCanopy } from '../parachute.js'

export const REWARD = 1200
const RANGE = 1300, CONE = Math.cos(.42), LOCK = 1.15, RELOAD = 1, EDGE = 1780, FLARE_REST = 3.5, HIT = .32
const rand = (random, a, b) => a + random() * (b - a)

/** Turns a direction towards another by at most `most` radians. Both are unit vectors; changes and returns the first. */
export function steer(d, to, most) {
  const c = clamp(d.x * to.x + d.y * to.y + d.z * to.z, -1, 1), angle = Math.acos(c)
  if (angle < 1e-4) return d
  const k = Math.min(1, most / angle), s = Math.sin(angle)
  if (s < 1e-3) { d.x += to.z * .02; d.z -= to.x * .02 } else { const a = Math.sin((1 - k) * angle) / s, b = Math.sin(k * angle) / s; d.x = d.x * a + to.x * b; d.y = d.y * a + to.y * b; d.z = d.z * a + to.z * b }
  const n = Math.hypot(d.x, d.y, d.z) || 1; d.x /= n; d.y /= n; d.z /= n; return d
}

/** Rules of the battle without any drawing. The player's missiles never run out; the next one is ready after a second. map.heightAt is all it needs of the world. on(name, data) reports what happens. */
export function createBattle({ map, random = Math.random, on = () => {}, others = () => [] }) {
  const state = { on: false, t: 0, level: 1, enemies: [], missiles: [], reload: 0, target: null, lock: 0, flares: 0, rest: 0, danger: false, down: 0, total: 0, wing: 0, queue: [] }
  let next = 0, id = 0
  const dir = body => { const c = Math.cos(body.pitch || 0); return { x: Math.sin(body.heading) * c, y: Math.sin(body.pitch || 0), z: -Math.cos(body.heading) * c } }
  function begin(body, count, level = 1) {
    Object.assign(state, { on: true, t: 0, level, reload: 0, target: null, lock: 0, flares: 0, rest: 0, danger: false, down: 0, total: count, wing: rand(random, 8, 12) }); state.missiles.length = state.enemies.length = state.queue.length = 0; next = rand(random, 13, 18)
    // They come from the side of the map with the most room, spread out side by side.
    let way = body.heading; if (Math.abs(body.x + Math.sin(way) * 1500) > EDGE || Math.abs(body.z - Math.cos(way) * 1500) > EDGE) way = Math.atan2(-body.x, body.z)
    for (let i = 0; i < count; i++) {
      const a = way + (i - (count - 1) / 2) * .16, r = 1450 + i * 60, x = clamp(body.x + Math.sin(a) * r, -EDGE, EDGE), z = clamp(body.z - Math.cos(a) * r, -EDGE, EDGE)
      state.enemies.push({ id: ++id, x, z, y: Math.max(body.y + 40 + i * 25, map.heightAt(x, z) + 170), heading: wrapAngle(a + Math.PI), pitch: 0, roll: 0, turn: 0, speed: 76, mode: 'hunt', left: 0, side: i % 2 ? 1 : -1, alive: true, tricks: level > 1 && random() < Math.min(.6, level * .18) ? 1 : 0, vx: 0, vy: 0, vz: 0 })
    }
    on('begin', { count })
  }
  function end(won) { if (!state.on) return; state.on = false; state.target = null; state.lock = 0; state.danger = false; on('end', { won, down: state.down, total: state.total }) }
  function launch(from, d, target, own, extra = {}) { const m = { id: ++id, x: from.x + d.x * 9, y: from.y - 1.2 + d.y * 9, z: from.z + d.z * 9, d: { ...d }, target, own, t: 0, speed: own ? 150 : 120, top: own ? 330 : 205, turn: own ? 2.6 : 1.05, life: own ? 9 : 8, ...extra }; state.missiles.push(m); on('launch', m); return m }
  /** salvo: how many missiles go at once, each at another jet ahead as long as there are enough. */
  function fire(body, salvo = 1) {
    if (!state.on) return false
    if (state.reload > 0) return false
    if (state.lock < 1 || !state.target?.alive) { on('nolock'); return false }
    state.reload = RELOAD; launch(body, dir(body), state.target, true)
    if (salvo > 1) {
      const more = [...state.enemies, ...others()].filter(e => e !== state.target && e.alive && e.far < RANGE * 1.15 && e.ahead > .3).sort((a, b) => a.far * (2 - a.ahead) - b.far * (2 - b.ahead)), list = [state.target, ...more]
      state.reload = 1.5; for (let i = 1; i < salvo; i++) state.queue.push({ wait: i * .12, side: i % 2 ? 1 : -1, wide: Math.ceil(i / 2), target: list[i % list.length] })
    }
    return true
  }
  function flares(body) { if (!state.on || state.rest > 0) return false; state.flares = 2.4; state.rest = FLARE_REST; on('flares', body); return true }
  /** Closest enemy in front of the nose, and how long it has been there. */
  function aim(dt, body) {
    const d = dir(body); let best = null, score = Infinity
    for (const e of [...state.enemies, ...others()]) { if (!e.alive) continue; const x = e.x - body.x, y = e.y - body.y, z = e.z - body.z, n = Math.hypot(x, y, z), c = (x * d.x + y * d.y + z * d.z) / n; e.far = n; e.ahead = c; if (n > RANGE || c < CONE) continue; const s = n * (2 - c) * (e === state.target ? .6 : 1); if (s < score) { score = s; best = e } }
    if (best !== state.target) { state.target = best; state.lock = 0 }
    if (best) { const before = state.lock; state.lock = Math.min(1, state.lock + dt / LOCK); if (before < 1 && state.lock >= 1) on('lock') }
  }
  function pilot(e, dt, body) {
    const dx = body.x - e.x, dz = body.z - e.z, far = Math.hypot(dx, dz), chased = state.missiles.some(m => m.target === e && Math.hypot(m.x - e.x, m.z - e.z) < 420)
    e.left -= dt
    if (e.mode === 'hunt' && (far < 230 || chased)) { e.mode = 'break'; e.left = rand(random, 3, 5.5); e.side = random() < .5 ? -1 : 1 } else if (e.mode === 'break' && e.left < 0) { e.mode = 'away'; e.left = rand(random, 2.5, 5) } else if (e.mode === 'away' && e.left < 0) e.mode = 'hunt'
    let want = e.mode === 'hunt' ? wrapAngle(Math.atan2(dx + body.vx * 2, -(dz + body.vz * 2)) - e.heading) : e.mode === 'break' ? e.side * 1.5 : 0
    const outward = Math.max(Math.abs(e.x), Math.abs(e.z)) > EDGE - 160; if (outward) want = wrapAngle(Math.atan2(-e.x, e.z) - e.heading)
    const most = (chased ? .5 : .36) + Math.min(.08, state.level * .015); e.turn += (clamp(want * .9, -most, most) - e.turn) * (1 - Math.exp(-dt * 2.2)); e.heading = wrapAngle(e.heading + e.turn * dt)
    e.speed += ((chased ? 92 : 78) - e.speed) * (1 - Math.exp(-dt * .8))
    const sx = Math.sin(e.heading), sz = -Math.cos(e.heading); let floor = -1e9; for (const k of [0, 130, 300, 520]) floor = Math.max(floor, map.heightAt(e.x + sx * k, e.z + sz * k) + 85 - k * .06)
    const high = Math.max(floor, clamp(body.y + (e.mode === 'break' ? e.side * 70 : 15), 0, 940)), path = clamp((high - e.y) * .008, -.32, .5)
    e.pitch += (path - e.pitch) * (1 - Math.exp(-dt * 1.6)); e.roll += (clamp(Math.atan(e.speed * e.turn / 9.81) * .85, -1.25, 1.25) - e.roll) * (1 - Math.exp(-dt * 3))
    e.vx = sx * e.speed * Math.cos(e.pitch); e.vz = sz * e.speed * Math.cos(e.pitch); e.vy = e.speed * Math.sin(e.pitch); e.x += e.vx * dt; e.z += e.vz * dt; e.y = Math.max(e.y + e.vy * dt, map.heightAt(e.x, e.z) + 24)
    if (e.mode === 'hunt' && state.t > next && far < 1000 && far > 280 && !state.missiles.some(m => !m.own)) {
      const n = Math.hypot(dx, body.y - e.y, dz), d = dir(e); if ((dx * d.x + (body.y - e.y) * d.y + dz * d.z) / n > .86) { next = state.t + rand(random, 12, 19) / (1 + state.level * .08); launch(e, d, 'player', false) }
    }
  }
  function guide(m, dt, body) {
    m.t += dt; m.speed += (m.top - m.speed) * (1 - Math.exp(-dt * 1.6))
    const goal = m.target === 'player' ? body : m.target
    if (m.target === 'player' && state.flares > 0 && Math.hypot(body.x - m.x, body.y - m.y, body.z - m.z) < 900) { m.target = { x: body.x - body.vx * .5, y: body.y - 25, z: body.z - body.vz * .5, flare: true, alive: true }; on('fooled', m); return true }
    if (m.own && goal.tricks && Math.hypot(goal.x - m.x, goal.z - m.z) < 260) { goal.tricks--; m.target = { x: goal.x - goal.vx * .6, y: goal.y - 30, z: goal.z - goal.vz * .6, flare: true, alive: true }; on('trick', goal); return true }
    const x = goal.x - m.x, y = goal.y - m.y, z = goal.z - m.z, n = Math.hypot(x, y, z), lead = goal.flare ? 0 : clamp(n / m.speed, 0, 1.6), to = { x: x + (goal.vx || 0) * lead, y: y + (goal.vy || 0) * lead, z: z + (goal.vz || 0) * lead }, k = Math.hypot(to.x, to.y, to.z) || 1
    to.x /= k; to.y /= k; to.z /= k; steer(m.d, to, m.turn * dt)
    const step = m.speed * dt, along = clamp(x * m.d.x + y * m.d.y + z * m.d.z, 0, step), miss = Math.hypot(x - m.d.x * along, y - m.d.y * along, z - m.d.z * along)
    m.x += m.d.x * step; m.y += m.d.y * step; m.z += m.d.z * step
    if (miss < (m.own ? 13 : 9)) { if (goal.flare) on('burst', m); else if (goal === body) on('hurt', { missile: m, amount: HIT }); else if (goal.alive) { goal.alive = false; state.down++; on('down', { enemy: goal, mine: !m.wing }) } return false }
    if (m.t > m.life || !goal.flare && goal !== body && !goal.alive || m.y < map.heightAt(m.x, m.z)) { on('burst', m); return false }
    return true
  }
  /** body: the player's jet. helpers: true while the player's own fighters fly along; they shoot too. */
  function update(dt, body, helpers = false) {
    if (!state.on) return
    state.t += dt; state.flares = Math.max(0, state.flares - dt); state.rest = Math.max(0, state.rest - dt)
    state.reload = Math.max(0, state.reload - dt)
    for (const e of state.enemies) if (e.alive) pilot(e, dt, body)
    aim(dt, body)
    state.queue = state.queue.filter(shot => {
      if ((shot.wait -= dt) > 0) return true; if (!shot.target.alive) return false
      const a = body.heading + shot.side * shot.wide * .09, c = Math.cos(body.pitch || 0); launch({ x: body.x + Math.cos(body.heading) * shot.side * 3.5, y: body.y, z: body.z + Math.sin(body.heading) * shot.side * 3.5 }, { x: Math.sin(a) * c, y: Math.sin(body.pitch || 0), z: -Math.cos(a) * c }, shot.target, true); return false
    })
    if (helpers && (state.wing -= dt) < 0) { state.wing = rand(random, 11, 17); const e = state.enemies.find(k => k.alive && k !== state.target && k.far < 1500); if (e) { const side = random() < .5 ? -32 : 32; launch({ x: body.x + Math.cos(body.heading) * side, y: body.y + 3, z: body.z + Math.sin(body.heading) * side }, dir(body), e, true, { wing: true }) } }
    for (let i = state.missiles.length - 1; i >= 0; i--) if (!guide(state.missiles[i], dt, body)) { on('gone', state.missiles[i]); state.missiles.splice(i, 1) }
    state.danger = state.missiles.some(m => m.target === 'player')
    if (state.on && !state.enemies.some(e => e.alive)) end(true)
  }
  return { state, begin, end, fire, flares, update }
}

function icon(draw, color) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96; const c = canvas.getContext('2d'); c.lineWidth = 7; c.strokeStyle = c.fillStyle = color; c.lineJoin = 'round'; draw(c)
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace
  return new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false })
}
const corners = c => { for (const [x, y] of [[14, 14], [82, 14], [82, 82], [14, 82]]) { const a = x < 48 ? 20 : -20, b = y < 48 ? 20 : -20; c.beginPath(); c.moveTo(x + a, y); c.lineTo(x, y); c.lineTo(x, y + b); c.stroke() } }
const diamond = c => { c.beginPath(); c.moveTo(48, 6); c.lineTo(90, 48); c.lineTo(48, 90); c.lineTo(6, 48); c.closePath(); c.stroke() }
const arrow = c => { c.beginPath(); c.moveTo(48, 8); c.lineTo(84, 80); c.lineTo(48, 62); c.lineTo(12, 80); c.closePath(); c.fill() }

/** The battle as the player sees it. makeJet() resolves to a jet body with a model. */
export function createCombat({ scene, camera, map, sparks, makeJet, play = () => {}, tell = () => {}, onHurt = () => {}, onDown = () => {}, onEnd = () => {}, others = () => [], random = Math.random }) {
  const jets = [], falling = [], pilots = [], missiles = new Map(), pool = [], marks = [], icons = { box: icon(corners, '#ff5a4f'), lock: icon(diamond, '#ffd24a'), hot: icon(c => { diamond(c); c.beginPath(); c.arc(48, 48, 9, 0, 7); c.fill() }, '#ff3b2f'), arrow: icon(arrow, '#ff5a4f') }
  const lockMark = new THREE.Sprite(icons.lock), pointer = new THREE.Sprite(icons.arrow), v = new THREE.Vector3(), up = new THREE.Vector3(0, 0, -1)
  for (const mark of [lockMark, pointer]) { mark.renderOrder = 999; mark.visible = false; mark.frustumCulled = false; scene.add(mark) }
  const skin = new Map(), shell = new THREE.CylinderGeometry(.16, .16, 3.1, 8).rotateX(Math.PI / 2), fin = new THREE.BoxGeometry(1.05, .05, .5).translate(0, 0, 1.25), white = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: .5 }), suit = new THREE.MeshStandardMaterial({ color: 0x3b4636, roughness: .9 }), figure = new THREE.CapsuleGeometry(.24, 1.1, 3, 8)
  let loading = null, wait = 0, quietFor = rand(random, 50, 95), beeps = 0, bang = 0, lost = false
  const battle = createBattle({ map, random, others, on(name, d) {
    if (name === 'launch') { play(d.own ? 'whoosh' : 'beep', { rate: d.own ? .62 : 1.5, volume: 1 }); if (d.own) bang = .25; else tell('Missile! Press X for flares') }
    else if (name === 'lock') tell('Locked. Press Space'); else if (name === 'nolock') tell('Keep a jet in front of you until it is locked')
    else if (name === 'flares') { play('whoosh', { rate: 1.3, volume: .6 }); for (let i = 0; i < 12; i++) { const side = (i % 2 ? 1 : -1) * (9 + random() * 12), c = Math.cos(d.heading), s = Math.sin(d.heading), more = { drag: .9, fall: 9, wait: Math.floor(i / 2) * .09 }, at = [d.x, d.y - 1, d.z, d.vx * .6 + c * side, -6 - random() * 6, d.vz * .6 + s * side]; sparks.glow.add(...at, { ...more, life: 2.6, size: 2.6, grow: 1, color: [7, 4.6, 2] }); for (let k = 0; k < 5; k++) sparks.smoke.add(...at, { ...more, wait: more.wait + k * .05, life: 3.4, size: .8, grow: 4, color: [.95, .94, .9] }) } }
    else if (name === 'fooled') tell('The missile went for your flares'); else if (name === 'trick') tell('It used flares. Fire again')
    else if (name === 'burst') sparks.blast(d.x, d.y, d.z, 16); else if (name === 'hurt') { sparks.blast(d.missile.x, d.missile.y, d.missile.z, 20); onHurt(d.amount) }
    else if (name === 'down') { const jet = jets.find(k => k.enemy === d.enemy), e = d.enemy; sparks.blast(e.x, e.y, e.z, 42); if (jet) { jet.enemy = null; falling.push({ jet, ...e, t: 0, spin: random() < .5 ? -1 : 1 }) } bail(e); onDown(d.mine) }
    else if (name === 'end') { quietFor = rand(random, 130, 240); onEnd(d) }
  } })
  const { state } = battle
  async function load(count) { while (jets.length < count) { const body = await makeJet(); body.model.traverse(part => { if (!part.isMesh || !part.material?.color || part.material.transparent) return; const old = part.material; if (!skin.has(old)) { const fresh = old.clone(); fresh.color.multiply(new THREE.Color(.62, .2, .17)); skin.set(old, fresh) } part.material = skin.get(old) }); body.model.visible = false; scene.add(body.model); jets.push({ body, enemy: null }) } }
  function bail(e) { const canopy = createCanopy({ colors: ['#e8622c', '#f2f0e8', '#e8622c'], width: 6.4, chord: 2.6, cells: 9 }), man = new THREE.Mesh(figure, suit); man.position.y = -.55; canopy.group.add(man); canopy.group.position.set(e.x, e.y + 12, e.z); canopy.group.rotation.y = -e.heading; scene.add(canopy.group); pilots.push({ canopy, vx: e.vx * .25, vz: e.vz * .25, t: 0 }); if (pilots.length > 4) pilots.shift().canopy.destroy() }
  /** Starts a battle. Resolves to false when it cannot start. */
  function begin(body, count, level) {
    if (state.on || loading) return false
    loading = load(count).then(() => { loading = null; if (lost || !body.model || body.onGround || body.crashed) return; battle.begin(body, count, level); let i = 0; for (const jet of jets) { jet.enemy = null; jet.body.model.visible = false } for (const f of falling) f.jet = null; falling.length = 0; for (const e of state.enemies) jets[i++].enemy = e }, error => { loading = null; console.warn('No enemy jets', error) })
    return true
  }
  function place(body, e) { body.x = e.x; body.y = e.y; body.z = e.z; body.heading = e.heading; body.pitch = e.pitch; body.roll = e.roll; body.vx = e.vx; body.vy = e.vy; body.vz = e.vz; body.engine = 1; body.throttle = .8; body.gearDown = 0; body.onGround = false; body.applyToModel() }
  function trail(from, x, y, z, size, tone, life, gap) { const n = Math.min(16, Math.floor(Math.hypot(x - from.x, y - from.y, z - from.z) / gap)); if (!n) return; for (let i = 1; i <= n; i++) sparks.smoke.add(from.x + (x - from.x) * i / n, from.y + (y - from.y) * i / n, from.z + (z - from.z) * i / n, (random() - .5) * 1.5, .3, (random() - .5) * 1.5, { life, size, grow: size * 4, drag: 1, color: tone }); from.x = x; from.y = y; from.z = z }
  function drawMissiles() {
    for (const m of state.missiles) {
      let item = missiles.get(m); if (!item) { item = pool.pop(); if (!item) { item = new THREE.Group(); item.add(new THREE.Mesh(shell, white)); for (const r of [Math.PI / 4, -Math.PI / 4]) { const f = new THREE.Mesh(fin, white); f.rotation.z = r; item.add(f) } scene.add(item) } item.userData.last = { x: m.x, y: m.y, z: m.z }; missiles.set(m, item) }
      item.visible = true; item.position.set(m.x, m.y, m.z); item.quaternion.setFromUnitVectors(up, v.set(m.d.x, m.d.y, m.d.z)); sparks.glow.add(m.x - m.d.x * 2, m.y - m.d.y * 2, m.z - m.d.z * 2, 0, 0, 0, { life: .06, size: m.own ? 3 : 6, color: m.own ? [6, 4.4, 2.6] : [7, 2, .7] }); trail(item.userData.last, m.x, m.y, m.z, .8, m.own ? [.93, .93, .95] : [.5, .46, .44], 5, 5)
    }
    for (const [m, item] of missiles) if (!state.missiles.includes(m)) { item.visible = false; pool.push(item); missiles.delete(m) }
  }
  function drawMarks(body, show) {
    let i = 0; const alive = show ? state.enemies.filter(e => e.alive) : []
    for (const e of alive) { let mark = marks[i++]; if (!mark) { mark = new THREE.Sprite(icons.box); mark.renderOrder = 998; mark.frustumCulled = false; marks.push(mark); scene.add(mark) } mark.visible = true; mark.position.set(e.x, e.y, e.z); mark.scale.setScalar(clamp(34 / (e.far || 900), .042, .12)) }
    for (; i < marks.length; i++) marks[i].visible = false
    const { target } = state; lockMark.visible = !!target && show
    if (target && show) { lockMark.position.set(target.x, target.y, target.z); lockMark.material = state.lock >= 1 ? icons.hot : icons.lock; lockMark.scale.setScalar(clamp(34 / target.far, .042, .12) * (1.25 + (1 - state.lock) * 1.8)); lockMark.material.rotation = (1 - state.lock) * 1.6 }
    pointer.visible = false; if (!alive.length || target) return
    const e = alive.reduce((a, b) => a.far < b.far ? a : b); v.set(e.x, e.y, e.z).applyMatrix4(camera.matrixWorldInverse); const h = Math.tan(camera.fov * Math.PI / 360), w = h * camera.aspect, inside = v.z < 0 && Math.abs(v.x / v.z) < w * .9 && Math.abs(v.y / v.z) < h * .85; if (inside) return
    const a = Math.atan2(v.y * (v.z > 0 ? .4 : 1), v.x), r = Math.min(w * .62 / Math.max(.01, Math.abs(Math.cos(a))), h * .62 / Math.max(.01, Math.abs(Math.sin(a)))); pointer.visible = true; pointer.position.set(Math.cos(a) * r, Math.sin(a) * r, -1).applyMatrix4(camera.matrixWorld); pointer.scale.setScalar(.055); pointer.material.rotation = a - Math.PI / 2
  }
  /** body: the player's fighter in the air, or null. armed: a battle may start by itself. */
  function update(dt, body, { helpers = false, armed = true, hurry = 1, count = 2, level = 1 } = {}) {
    if (!body) { if (state.on) { battle.end(false); tell('The Korvath jets turned back') } } else if (!state.on && armed && !loading && (quietFor -= dt * hurry) < 0) { quietFor = 60; if (begin(body, count, level)) tell('Korvath jets have crossed the border') }
    if (body && state.on) battle.update(dt, body, helpers)
    for (const jet of jets) { const { enemy, body: model } = jet, shown = !!enemy && state.on; if (!falling.some(f => f.jet === jet)) model.model.visible = shown; if (!shown) continue; place(model, enemy); const s = Math.sin(enemy.heading), c = Math.cos(enemy.heading); sparks.glow.add(enemy.x - s * 7, enemy.y, enemy.z + c * 7, 0, 0, 0, { life: .05, size: 1.6, color: [4, 1.6, .6] }) }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i]; f.t += dt; f.vy -= 9.81 * dt; f.vx *= 1 - dt * .25; f.vz *= 1 - dt * .25; f.last ??= { x: f.x, y: f.y, z: f.z }; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.roll += f.spin * 3.2 * dt; f.pitch = Math.max(-1.2, f.pitch - dt * .35)
      if (f.jet) place(f.jet.body, f); trail(f.last, f.x, f.y, f.z, 2.4, [.13, .12, .12], 6, 7); sparks.glow.add(f.x, f.y, f.z, 0, 0, 0, { life: .1, size: 5, color: [5, 1.7, .4] })
      if (f.y < map.heightAt(f.x, f.z) || f.t > 14) { sparks.blast(f.x, Math.max(f.y, map.heightAt(f.x, f.z)) + 1, f.z, 34, true); if (f.jet) f.jet.body.model.visible = false; falling.splice(i, 1) }
    }
    for (let i = pilots.length - 1; i >= 0; i--) { const p = pilots[i], at = p.canopy.group.position; p.t += dt; p.vx += (1.5 - p.vx) * dt * .8; p.vz += (.8 - p.vz) * dt * .8; at.x += p.vx * dt; at.z += p.vz * dt; at.y -= 5.2 * dt; const k = Math.min(1, p.t / 1.2); p.canopy.group.scale.set(.1 + .9 * k, .4 + .6 * k, .1 + .9 * k); p.canopy.group.rotation.z = Math.sin(p.t * 1.1) * .12; if (at.y < map.heightAt(at.x, at.z) + 1.4 || p.t > 150) { p.canopy.destroy(); pilots.splice(i, 1) } }
    drawMissiles(); drawMarks(body, !!body && state.on)
    if (state.on && body) { if ((beeps -= dt) <= 0) { if (state.danger) { beeps = .14; play('beep', { rate: 1.7, volume: .9 }) } else if (state.target) { beeps = state.lock >= 1 ? .16 : .34; play('beep', { rate: state.lock >= 1 ? 1.15 : .8, volume: .4 }) } } } bang = Math.max(0, bang - dt); wait = Math.max(0, wait - dt)
  }
  return {
    state, update, begin, get busy() { return state.on || !!loading },
    bail, fire(body, salvo) { if (wait > 0) return false; wait = .45; return battle.fire(body, salvo) }, flares: body => battle.flares(body), end: () => battle.end(false),
    hud: () => state.on ? { left: state.enemies.filter(e => e.alive).length, total: state.total, loaded: state.reload <= 0, lock: state.lock, far: state.target ? Math.round(state.target.far) : 0, danger: state.danger, ready: state.rest <= 0 } : null,
    enemies: () => state.on ? state.enemies.filter(e => e.alive) : [],
    destroy() { lost = true; for (const p of pilots) p.canopy.destroy(); for (const mark of [lockMark, pointer, ...marks]) scene.remove(mark); for (const { body } of jets) scene.remove(body.model); for (const item of [...missiles.values(), ...pool]) scene.remove(item); for (const m of Object.values(icons)) { m.map.dispose(); m.dispose() } for (const m of skin.values()) m.dispose(); for (const thing of [shell, fin, white, suit, figure]) thing.dispose() },
  }
}
