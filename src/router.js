import { createRouter, createWebHistory } from 'vue-router'

// Pages are loaded on demand, so the list of museums opens without the 3D code.
export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'hub', component: () => import('./views/HubView.vue') },
    // /sen-uchun-muzey-a7k92 — the page itself checks that the address is a real museum code.
    { path: '/:slug', name: 'museum', component: () => import('./views/MuseumPage.vue'), props: true },
    { path: '/:rest(.*)*', name: 'missing', component: () => import('./views/MissingView.vue') }
  ],
  scrollBehavior: () => ({ top: 0 })
})
