// node scripts/play.mjs [scenario,...]   Plays the assembled game through the real page and writes artifacts/play-*.jpg.
import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
import { scenarios } from './play-scenarios.mjs'
const names = (process.argv[2] || Object.keys(scenarios).join(',')).split(',')
const slot = '.shotlock', began = Date.now()
for (;;) {
  try { await fs.mkdir(slot); break } catch {
    if (await fs.stat(slot).then(s => Date.now() - s.mtimeMs, () => 0) > 100000) await fs.rm(slot, { recursive: true, force: true })
    if (Date.now() - began > 240000) { console.log('GAVE UP waiting for the browser lock'); process.exit(2) }
    await new Promise(r => setTimeout(r, 250))
  }
}
let browser
try {
  browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' } : {}), args: ['--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors = []
  page.on('pageerror', e => errors.push(e.stack?.split('\n').slice(0, 3).join(' | ') || e.message))
  page.on('console', m => { const t = m.text(); if (/X4122|PCFSoft|404/.test(t)) return; if (m.type() === 'error') errors.push(t.slice(0, 400)); else if (t.startsWith('#') || m.type() === 'warning') console.log(t.slice(0, 300)) })
  const t0 = Date.now()
  await page.goto(`${process.env.TEST_URL || 'http://127.0.0.1:5174'}/open.html`)
  const up = await page.waitForFunction(() => window.__open, null, { timeout: 80000 }).then(() => true, () => false)
  console.log(`loaded in ${Date.now() - t0} ms`)
  const tools = {
    page, shot: name => page.screenshot({ path: `artifacts/play-${name}.jpg`, type: 'jpeg', quality: 80 }), wait: ms => page.waitForTimeout(ms), errors,
    read: () => page.evaluate(() => { const d = window.__open.debug, p = d.player, r = d.info(); return { phase: d.state.phase, mode: d.state.mode, x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), kmh: Math.round(p.speed * 3.6), fps: d.state.fps, scale: +d.state.scale.toFixed(2), calls: r.calls, tris: r.triangles, wanted: d.police.state.status + d.police.state.level, cash: d.state.cash } }),
  }
  if (!up) await tools.shot('error')
  else for (const name of names) { const t = Date.now(); try { console.log(`== ${name}`); await scenarios[name](tools) } catch (e) { console.log(`FAILED ${name}: ${e.message.slice(0, 300)}`); await tools.shot(`${name}-failed`) } console.log(`   ${((Date.now() - t) / 1000).toFixed(1)} s`) }
  console.log('errors', JSON.stringify([...new Set(errors)].slice(0, 8), null, 1))
} finally { await browser?.close(); await fs.rm(slot, { recursive: true, force: true }) }
