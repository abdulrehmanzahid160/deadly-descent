// node scripts/shot.mjs <demo> [--only a,b] [--query "x=1"] [--size 1280x720] [--bench]
// Writes artifacts/<demo>-<shot>.jpg. Locks keep it to one Chrome at a time, or two when memory allows (the laptop has very little free RAM).
import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
import os from 'node:os'
const [demo, ...rest] = process.argv.slice(2)
const opt = name => { const i = rest.indexOf(`--${name}`); return i < 0 ? undefined : rest[i + 1] }
// Slot 0 is always available. Slot 1 opens only when there is memory for a second Chrome. A benchmark takes both,
// so nothing else disturbs its timing.
const SLOTS = ['.shotlock', '.shotlock2'], ROOM = 1.4 * 2 ** 30, bench = rest.includes('--bench'), owned = []
await fs.mkdir('artifacts', { recursive: true })
async function take(slot) {
  try { await fs.mkdir(slot); owned.push(slot); return true } catch {
    const age = await fs.stat(slot).then(s => Date.now() - s.mtimeMs, () => 0)
    if (age > 100000) await fs.rm(slot, { recursive: true, force: true })
    return false
  }
}
const release = () => Promise.all(owned.map(slot => fs.rm(slot, { recursive: true, force: true })))
const began = Date.now()
for (;;) {
  if (owned.length || await take(SLOTS[0])) { if (!bench || await take(SLOTS[1])) break }
  else if (!bench && os.freemem() > ROOM && await take(SLOTS[1])) break
  if (Date.now() - began > 240000) { await release(); console.log('GAVE UP waiting for the browser lock'); process.exit(2) }
  await new Promise(r => setTimeout(r, 300 + Math.random() * 300))
}
let browser
try {
  browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' } : {}), args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
  const [width, height] = (opt('size') || '1280x720').split('x').map(Number)
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', e => console.log('PAGE ERROR', e.message))
  page.on('console', m => { if (!/X4122|PCFSoft|favicon|status of 404/.test(m.text()) && (['error', 'warning'].includes(m.type()) || m.text().startsWith('#'))) console.log(m.type(), m.text().slice(0, 600)) })
  await page.goto(`${process.env.TEST_URL || 'http://127.0.0.1:5174'}/dev.html?demo=${demo}&${opt('query') || ''}`)
  await page.waitForFunction(() => window.__demo && (window.__demo.ready || window.__demo.error), null, { timeout: 60000 })
  const error = await page.evaluate(() => window.__demo.error)
  if (error) { console.log('DEMO ERROR', error); process.exitCode = 1 } else {
    const only = opt('only')?.split(',')
    for (const shot of (await page.evaluate(() => window.__demo.shots)).filter(s => !only || only.includes(s))) {
      const info = await page.evaluate(s => window.__demo.shoot(s), shot)
      const path = `artifacts/${demo}-${shot}.jpg`
      await page.screenshot({ path, type: 'jpeg', quality: 82 })
      const ms = rest.includes('--bench') ? await page.evaluate(() => window.__demo.bench(40)) : undefined
      console.log(path, JSON.stringify(info), ms ? `${ms} ms/frame` : '')
    }
  }
} finally { await browser?.close(); await release() }
