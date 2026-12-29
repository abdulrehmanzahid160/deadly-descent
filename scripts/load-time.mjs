// node scripts/load-time.mjs <url>   When does each loading step appear, and what is the page waiting for?
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ headless: true, ...(process.platform === 'win32' ? { executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' } : {}), args: ['--enable-webgl', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1); let long = 0
  await page.addInitScript(() => { window.__long = []; new PerformanceObserver(list => { for (const e of list.getEntries()) if (e.duration > 400) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]) }).observe({ entryTypes: ['longtask'] }) })
  page.on('pageerror', e => console.log(at(), 'ERROR', e.message)); page.on('response', r => { if (r.status() >= 400) console.log(at(), r.status(), r.url()) })
  await page.goto(process.argv[2]); console.log(at(), 'page')
  let last = ''
  while (Date.now() - t0 < 50000) {
    const text = await page.evaluate(() => [...document.querySelectorAll('button')].some(b => /^start$/i.test(b.textContent.trim())) ? 'READY' : document.body.innerText.replace(/\s+/g, ' ').slice(-60)).catch(() => '')
    if (text !== last) { console.log(at(), text); last = text } if (text === 'READY') break
    await new Promise(r => setTimeout(r, 250))
  }
  console.log('blocked (start, ms):', JSON.stringify(await page.evaluate(() => window.__long)), long || '')
  const slow = await page.evaluate(() => performance.getEntriesByType('resource').map(r => [r.name.split('/').pop().slice(0, 30), Math.round(r.startTime), Math.round(r.duration)]).sort((a, b) => b[2] - a[2]).slice(0, 5)); console.log('slowest files', JSON.stringify(slow))
} finally { await browser.close() }
