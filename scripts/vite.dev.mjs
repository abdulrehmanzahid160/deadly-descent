// Shared development server for module demos. HMR is off so that one person's
// edit never reloads a page while another screenshot is being taken.
import { defineConfig } from 'vite'
export default defineConfig({
  root: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
  server: { host: '127.0.0.1', port: 5174, strictPort: true, hmr: false, watch: { ignored: ['**/artifacts/**', '**/dist/**', '**/.shotlock/**'] } },
})
