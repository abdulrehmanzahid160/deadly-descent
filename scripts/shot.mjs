// node scripts/shot.mjs <demo> [--only a,b] [--query "x=1"] [--size 1280x720] [--bench]
// Writes artifacts/<demo>-<shot>.jpg. A lock keeps it to ONE Chrome at a time (the laptop has very little free RAM).
import { chromium } from '@playwright/test'
import fs from 'node:fs/promises'
const [demo, ...rest] = process.argv.slice(2)
const opt = name => { const i = rest.indexOf(`--${name}`); return i < 0 ? undefined : rest[i + 1] }
const LOCK = '.shotlock'
await fs.mkdir('artifacts', { recursive: true })
const began = Date.now()
for (;;) {
  try { await fs.mkdir(LOCK); break } catch {
    const age = await fs.stat(LOCK).then(s => Date.now() - s.mtimeMs, () => 0)
    if (age > 100000) { await fs.rm(LOCK, { recursive: true, force: true }); continue }
    if (Date.now() - began > 240000) { console.log('GAVE UP waiting for the browser lock'); process.exit(2) }
    await new Promise(r => setTimeout(r, 400 + Math.random() * 400))
  }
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
} finally { await browser?.close(); await fs.rm(LOCK, { recursive: true, force: true }) }
