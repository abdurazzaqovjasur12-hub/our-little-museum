import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

// While developing, `npm run server` serves the API on port 3000 and Vite forwards /api to it.
const api = { '/api': { target: 'http://localhost:3000', changeOrigin: true } }

export default defineConfig(({ mode }) => {
  // VITE_BASE is the folder the site lives in: "/" on its own domain or on Render, "/repo-name/" on GitHub Pages.
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const base = `/${String(env.VITE_BASE || '').replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/')
  return {
    plugins: [vue()],
    base,
    // Three.js in its own file: cached across visits and fetched alongside the museum's data.
    build: { rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
    server: { proxy: api },
    preview: { proxy: api }
  }
})
