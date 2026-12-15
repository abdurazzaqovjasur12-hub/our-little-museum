// After `vite build`: makes the build work on static hosts such as GitHub Pages.
// Pages has no "send every address to index.html" rule, but it shows 404.html for unknown addresses.
// A copy of index.html there lets /sen-uchun-muzey-a7k92 open the app, which then shows that museum.
import { copyFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html topilmadi: avval `vite build` ishlashi kerak.')
  process.exit(1)
}
copyFileSync(join(dist, 'index.html'), join(dist, '404.html'))
writeFileSync(join(dist, '.nojekyll'), '') // Pages must not run Jekyll over the files
console.log('dist/404.html va dist/.nojekyll yaratildi.')
