import { createRouter, createWebHistory } from 'vue-router'
import { STANDALONE } from './data/settings.js'

// Pages are loaded on demand, so the list of museums opens without the 3D code.
const serverRoutes = [
  { path: '/', name: 'hub', component: () => import('./views/HubView.vue') },
  // /sen-uchun-muzey-a7k92 — the page itself checks that the address is a real museum code.
  { path: '/:slug', name: 'museum', component: () => import('./views/MuseumPage.vue'), props: true },
  { path: '/:rest(.*)*', name: 'missing', component: () => import('./views/MissingView.vue') }
]
// Without a server there is one museum per browser, and every address leads to it.
const standaloneRoutes = [
  { path: '/', name: 'museum', component: () => import('./views/StandaloneView.vue') },
  { path: '/:rest(.*)*', redirect: '/' }
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: STANDALONE ? standaloneRoutes : serverRoutes,
  scrollBehavior: () => ({ top: 0 })
})
