import { blocked, showPhonePage } from './phone.js'

const root = document.getElementById('root')

if (blocked()) showPhonePage(root)
else {
  // loaded only here, so a phone never downloads the game
  Promise.all([import('react-dom/client'), import('./open/ui/App.jsx')]).then(([{ createRoot }, { default: App }]) => createRoot(root).render(<App />))
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'))
  }
}
