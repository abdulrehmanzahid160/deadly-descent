// node scripts/play-build.mjs [url]   Plays the built or live game with real keys only: start, run to a car, get in, drive.
import { chromium } from '@playwright/test'
const url = process.argv[2] || 'http://127.0.0.1:4173/', name = process.argv[3] || 'build'
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' } : {}), args: ['--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = [], t0 = Date.now(); let bytes = 0
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
  page.on('response', async r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); bytes += Number(r.headers()['content-length'] || 0) })
  await page.goto(url); const start = page.getByRole('button', { name: /^start$/i }); await start.waitFor({ timeout: 60000 })
  console.log(`ready in ${Date.now() - t0} ms, ${(bytes / 1e6).toFixed(1)} MB, title "${await page.title()}"`)
  const shot = part => page.screenshot({ path: `artifacts/${name}-${part}.jpg`, type: 'jpeg', quality: 80 }), hud = async () => (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 260)
  await start.click(); await page.waitForTimeout(1500); await shot('spawn')
  await page.keyboard.down('Shift'); await page.keyboard.down('w'); await page.waitForTimeout(1500); await page.keyboard.up('w'); await page.keyboard.up('Shift'); await page.waitForTimeout(600); console.log('at the cars:', await hud())
  await page.keyboard.press('f'); await page.waitForFunction(() => /km\/h/.test(document.body.innerText), null, { timeout: 12000 }).catch(() => console.log('did not get in')); await page.waitForTimeout(300); await page.keyboard.down('w'); await page.waitForTimeout(2300); await shot('drive'); console.log('driving:', await hud())
  console.log('errors', JSON.stringify([...new Set(errors)].slice(0, 8)))
} finally { await browser.close() }
