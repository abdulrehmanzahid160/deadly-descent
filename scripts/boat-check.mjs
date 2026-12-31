// Takes both speedboats out: node scripts/boat-check.mjs. Needs the dev server on 5174.
import { chromium } from 'playwright'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 1000, height: 600 } }), errors = [], shot = name => page.screenshot({ path: `artifacts/boat-${name}.jpg`, type: 'jpeg' })
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)) })
const run = (fn, arg) => page.evaluate(fn, arg), wait = ms => page.waitForTimeout(ms), info = () => run(() => { const { player, state, vehicles } = window.__open.debug, b = vehicles.find(v => v.id === window.boat).body; return { mode: state.mode, x: Math.round(b.x), z: Math.round(b.z), y: +b.y.toFixed(2), kmh: Math.round(b.speed * 3.6), walker: [Math.round(player.x), +player.y.toFixed(1), Math.round(player.z)] } })
try {
  await page.goto('http://127.0.0.1:5174/open.html'); await page.waitForFunction(() => window.__open?.debug?.state.phase === 'ready', null, { timeout: 60000 })
  await run(() => { const g = window.__open, d = g.debug; g.start(); g.setThreat('peace'); g.setWeather('clear'); d.state.hours = 15 })
  for (const [id, x, z, face] of [['boat-villa', -1640, 1640, 2.6], ['boat-marina', -770, 1666, 2.6]]) {
    await run(([boat, a, b, h]) => { window.boat = boat; const d = window.__open.debug; d.standAt(a, b, h, 36.5); d.rig.snap(h); d.rig.pitch = .2 }, [id, x, z, face]); await wait(2500); await shot(`${id}-jetty`); console.log(id, await info(), 'prompt:', await run(() => document.querySelector('.dd-prompt')?.innerText))
    await page.keyboard.press('f'); await wait(1200); await page.keyboard.down('w'); await wait(2500); if (id === 'boat-marina') await page.keyboard.down('d'); await wait(id === 'boat-marina' ? 600 : 1500); await page.keyboard.up('d'); await wait(2000); await shot(`${id}-out`); console.log(await info())
    if (id === 'boat-villa') { await page.keyboard.down('Shift'); await page.keyboard.down('a'); await wait(2200); await shot('turn'); await page.keyboard.up('a'); await page.keyboard.press('c'); await wait(1500); await shot('far'); await page.keyboard.up('Shift'); await page.keyboard.up('w'); await page.keyboard.press('f'); await wait(500); console.log('at sea:', await run(() => document.querySelector('.dd-toast, .dd-toasts')?.innerText), await info()); await page.keyboard.press('c') }
    await page.keyboard.up('w'); await page.keyboard.press('r'); await wait(700); await page.keyboard.press('f'); await wait(1200); console.log('back:', await info()); await shot(`${id}-back`)
  }
} finally { console.log(errors.length ? errors.slice(0, 6) : 'no errors'); await browser.close() }
