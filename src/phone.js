// Phones and tablets get a small page instead of the game for now. Set PHONES_BLOCKED to false to let them play again.
const PHONES_BLOCKED = true
const ADDRESS = 'deadly-descent.vercel.app'

// iPads call themselves a Mac, so a screen that only takes fingers counts as well; a laptop with a touch screen still has a mouse or touchpad.
export const isPhone = (agent, fingersOnly) => /Android|iPhone|iPad|iPod|Mobile/i.test(agent) || fingersOnly

export const blocked = () => PHONES_BLOCKED && isPhone(navigator.userAgent, matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)

async function copyAddress() {
  const text = `https://${ADDRESS}`
  try { await navigator.clipboard.writeText(text); return true } catch { /* some in-app browsers refuse; try the old way */ }
  const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true })
  document.body.append(box); box.select(); box.setSelectionRange(0, text.length)
  const done = document.execCommand('copy'); box.remove(); return done
}

export function showPhonePage(root) {
  const style = document.createElement('style')
  style.textContent = `
    html, body, #root { height: 100%; margin: 0; }
    .phone-page { box-sizing: border-box; min-height: 100%; display: flex; flex-direction: column; justify-content: flex-end; padding: 28px 24px max(32px, env(safe-area-inset-bottom)); color: #f4f4ef; font: 17px/1.5 system-ui, sans-serif; background: linear-gradient(0deg, rgba(9, 15, 17, .97) 30%, rgba(9, 15, 17, .15) 75%), #0b1316 url('/images/full-authority-cover-tall.jpg') 50% 0/cover; }
    .phone-page h1 { margin: 0 0 10px; font: italic 900 40px/1 Impact, 'Arial Narrow', system-ui, sans-serif; text-transform: uppercase; }
    .phone-page h1 span { color: #f6c65b; }
    .phone-page p { margin: 0 0 16px; max-width: 34em; }
    .phone-page strong { display: block; font-size: 20px; color: #f6c65b; overflow-wrap: anywhere; user-select: all; -webkit-user-select: all; }
    .phone-page button { width: 100%; max-width: 420px; min-height: 52px; border: 0; border-radius: 10px; background: #f6c65b; color: #111a1e; font: 700 18px system-ui, sans-serif; }`
  document.head.append(style)
  root.innerHTML = `<main class="phone-page"><h1>Full <span>Authority</span></h1><p>This game needs a PC or laptop. It doesn't run on phones yet.</p><p>Open this on your computer. It's free, with no download:<strong>${ADDRESS}</strong></p><button type="button">Copy link</button></main>`
  const button = root.querySelector('button')
  button.addEventListener('click', async () => { button.textContent = await copyAddress() ? 'Copied. Now open it on your computer' : 'Press and hold the address to copy it' })
}
