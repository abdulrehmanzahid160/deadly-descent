// Plays every mission by putting the player where the next step is: node scripts/mission-check.mjs [shots]   (needs the dev server)
import { chromium } from 'playwright'
const shots = process.argv[2] === 'shots', browser = await chromium.launch({ channel: 'chrome', headless: true, args: shots && !process.env.SOFT ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: shots ? { width: 960, height: 540 } : { width: 320, height: 180 } }), errors = []; page.on('pageerror', e => errors.push(e.message))
try {
  await page.goto(`http://127.0.0.1:${process.env.PORT || 5174}/open.html`); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 80000 })
  await page.evaluate(() => { const d = window.__open.debug; window.__open.start(); window.__open.setThreat('peace'); window.__open.setWeather('clear'); d.state.hours = 11
    window.hop = (kind, p, up = 0) => { const v = d.vehicles.find(k => k.kind === kind && k.id !== 'x'); if (d.state.mode !== kind || window.inside !== v) { d.enter(v); window.inside = v } v.body.place(p.x, p.z, 0); if (up) v.body.y += up; return v }
    window.hover = (v, t, seconds) => { for (let i = 0; i < seconds * 20; i++) { const b = v.body; b.x = t.x; b.z = t.z; b.y = d.map.lake.y + 8; b.vx = b.vy = b.vz = 0; b.pitch = b.roll = 0; b.onGround = false; b.engine = 1; d.simulate(1 / 20) } } })
  for (const { id, vehicle } of await page.evaluate(() => window.__open.getMissions().map(({ id, vehicle }) => ({ id, vehicle })))) {
    const first = await page.evaluate(([id, kind]) => { const g = window.__open, d = g.debug, cash = d.state.cash; g.startMission(id); window.cash = cash; const p = d.missions.hud(), t = p.target; window.hop(kind, { x: t.x + (id === 'boat' ? 0 : 6), z: t.z }, id === 'boat' ? 9 : 0); for (let i = 0; i < 10; i++) d.simulate(1 / 20); return { text: p.text, hidden: p.hidden, now: d.missions.hud()?.text } }, [id, vehicle === 'Car' ? 'car' : 'heli'])
    if (shots) { await page.evaluate(() => { const d = window.__open.debug, t = d.missions.hud()?.target; if (t) { d.standAt(t.x - 5, t.z + 7, .6); d.rig.snap(.6); d.rig.pitch = .12 } }); await page.waitForTimeout(2600); await page.screenshot({ path: `artifacts/mission-${id}.jpg`, type: 'jpeg', quality: 84 }) }
    const end = await page.evaluate(([id, kind]) => { const d = window.__open.debug, m = d.missions; if (!m.state.active) return 'lost'; let guard = 0; while (m.state.active && guard++ < 60) { const t = m.hud().target, wet = id === 'boat' && !m.state.active.aboard; const v = window.hop(kind, { x: t.x + (wet ? 0 : 5), z: t.z }, wet ? 9 : 0); if (wet) { window.hover(v, t, 11); } else for (let i = 0; i < 10; i++) d.simulate(1 / 20) } return { done: m.state.done[id] || 0, earned: Math.round(d.state.cash - window.cash), left: m.state.active?.leg ?? null } }, [id, vehicle === 'Car' ? 'car' : 'heli'])
    console.log(id, JSON.stringify(first), JSON.stringify(end))
  }
} catch (error) { console.log('FAILED', error.message.slice(0, 400)) }
console.log('errors', errors.slice(0, 5)); await browser.close()
