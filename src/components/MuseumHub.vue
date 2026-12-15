<script setup>
import { ref } from 'vue'
import CreateMuseumDialog from './CreateMuseumDialog.vue'
import ShareDialog from './ShareDialog.vue'
import { useBackButton } from '../composables/useBackButton.js'
import { slugFor } from '../utils/codes.js'
import { copyText } from '../utils/clipboard.js'
import { museumLink } from '../utils/links.js'

defineProps({
  museums: { type: Array, required: true }, // { code, name, createdAt }
  error: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  createError: { type: String, default: '' }
})
const emit = defineEmits(['open', 'create', 'remove', 'recover'])

const creating = ref(false)
const copied = ref('')
const sharing = ref(null) // the museum whose QR code is open
useBackButton(
  () => creating.value || sharing.value !== null,
  () => {
    creating.value = false
    sharing.value = null
  }
)

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr',
  'oktyabr', 'noyabr', 'dekabr']
function formatDate(time) {
  const date = new Date(time)
  return `${date.getDate()}-${MONTHS[date.getMonth()]}, ${date.getFullYear()}`
}

async function copy(museum) {
  const url = museumLink(museum.code)
  if (!(await copyText(url))) window.prompt('Havolani nusxalang:', url)
  copied.value = museum.code
  setTimeout(() => copied.value === museum.code && (copied.value = ''), 2000)
}
function remove(museum) {
  const ok = window.confirm(
    `“${museum.name}” muzeyi butunlay o'chirilsinmi?\nUning suratlari, matnlari va musiqasi qaytarib bo'lmaydigan bo'lib yo'qoladi.`
  )
  if (ok) emit('remove', museum.code)
}

// Each museum gets its own warm colour, always the same one.
function emblem(museum) {
  let hash = 0
  for (const char of museum.code) hash = (hash * 31 + char.charCodeAt(0)) % 360
  const hue = 18 + (hash % 40)
  return { background: `linear-gradient(135deg, hsl(${hue} 62% 70%), hsl(${hue - 8} 48% 42%))` }
}
const meta = (museum) => (museum.createdAt ? formatDate(museum.createdAt) : '')

const motes = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 53 + 7) % 100}%`,
  top: `${(i * 37 + 23) % 100}%`,
  animationDelay: `${-(i * 1.7)}s`,
  animationDuration: `${11 + (i % 5) * 2}s`
}))
</script>

<template>
  <section class="hub">
    <div class="light" aria-hidden="true"></div>
    <span v-for="(style, i) in motes" :key="i" class="mote" :style="style" aria-hidden="true"></span>

    <div class="content">
      <header class="rise" style="--d: 0.1s">
        <p class="eyebrow">Xotira muzeylari</p>
        <h1>SEN UCHUN MUZEY</h1>
        <p class="lead">
          Har bir muzey alohida: o'z suratlari, xatlari, musiqasi va noyob havolasi bor. Havolani
          ochgan hamma aynan shu muzeyni ko'radi. Ro'yxatdan o'tish shart emas.
        </p>
        <button class="create" @click="creating = true">
          <span aria-hidden="true">＋</span> Yangi muzey yaratish
        </button>
      </header>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <h2 v-if="museums.length" class="rise" style="--d: 0.3s">Men yaratgan muzeylar · {{ museums.length }}</h2>
      <ul v-if="museums.length">
        <li v-for="(museum, i) in museums" :key="museum.code" class="rise" :style="{ '--d': `${0.35 + Math.min(i, 8) * 0.07}s` }">
          <span class="emblem" :style="emblem(museum)" aria-hidden="true">
            {{ museum.name.charAt(0).toUpperCase() }}
          </span>
          <div class="info">
            <strong>{{ museum.name }}</strong>
            <small>{{ meta(museum) }}</small>
            <code>/{{ slugFor(museum.code) }}</code>
          </div>
          <div class="actions">
            <button class="enter" @click="emit('open', museum.code)">Kirish</button>
            <button class="share" @click="copy(museum)">
              {{ copied === museum.code ? 'Nusxalandi ✓' : 'Havola' }}
            </button>
            <button class="share" :aria-label="`${museum.name} QR-kodi`" @click="sharing = museum">QR</button>
            <button class="trash" :aria-label="`${museum.name} muzeyini o'chirish`" @click="remove(museum)">
              O'chirish
            </button>
          </div>
        </li>
      </ul>
      <div v-else class="empty rise" style="--d: 0.3s">
        <p>Bu qurilmada yaratilgan muzey yo'q.</p>
        <p>Birinchi muzeyingizni yaratib, havolasini yaqinlaringizga yuboring.</p>
      </div>

      <button class="recover" @click="emit('recover')">Tahrirlash huquqini tiklash</button>

      <p class="foot">
        Muzeylar serverda saqlanadi, havolasi bor har kim ko'ra oladi. Tahrirlash faqat muallifga
        ruxsat: muzeyni yaratgan brauzerga, maxfiy tahrirlash havolasiga yoki tiklash kodiga.
      </p>
    </div>

    <ShareDialog
      v-if="sharing"
      :url="museumLink(sharing.code)"
      :name="sharing.name"
      @close="sharing = null"
    />
    <CreateMuseumDialog
      v-if="creating"
      :busy="busy"
      :error="createError"
      @create="emit('create', $event)"
      @close="creating = false"
    />
  </section>
</template>

<style scoped>
.hub {
  position: absolute;
  inset: 0;
  display: flex;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: calc(28px + env(safe-area-inset-top)) 20px calc(28px + env(safe-area-inset-bottom));
  background: radial-gradient(ellipse at 50% 20%, rgba(70, 46, 30, 0.9), rgba(16, 11, 9, 1) 75%);
}
.light {
  position: fixed;
  top: -30vmax;
  left: 50%;
  width: 90vmax;
  height: 90vmax;
  margin-left: -45vmax;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 207, 135, 0.22), transparent 62%);
  animation: breathe 9s ease-in-out infinite;
  pointer-events: none;
}
.mote {
  position: fixed;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #ffe2ad;
  box-shadow: 0 0 10px 2px rgba(255, 214, 150, 0.7);
  opacity: 0;
  animation: float linear infinite;
  pointer-events: none;
}
.content {
  position: relative;
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
}
header {
  text-align: center;
  padding-top: 8px;
}
.eyebrow {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  color: #d8b46a;
}
h1 {
  margin: 10px 0 0;
  font-size: clamp(32px, 9vw, 52px);
  font-weight: 400;
  line-height: 1.12;
  text-shadow: 0 0 40px rgba(255, 205, 130, 0.35);
}
.lead {
  max-width: 440px;
  margin: 14px auto 0;
  font-size: 14px;
  line-height: 1.6;
  opacity: 0.75;
}
.create {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  margin-top: 26px;
  padding: 0 34px;
  border: 0;
  border-radius: 999px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.03em;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
  box-shadow: 0 10px 34px rgba(216, 180, 106, 0.32);
}
.create span {
  font-size: 20px;
  line-height: 1;
}
h2 {
  margin: 38px 0 12px;
  font-size: 13px;
  font-weight: 400;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #d8b46a;
}
ul {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 14px;
  padding: 14px;
  border-radius: 18px;
  background: rgba(38, 28, 22, 0.78);
  border: 1px solid rgba(232, 200, 140, 0.22);
}
.emblem {
  flex: none;
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 16px;
  font-size: 24px;
  color: #241a12;
}
.info {
  flex: 1;
  min-width: 0;
}
.info strong {
  display: block;
  font-size: 18px;
  font-weight: 400;
  overflow-wrap: anywhere;
}
.info code {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: rgba(246, 238, 226, 0.55);
  overflow-wrap: anywhere;
}
.share {
  padding: 0 16px;
}
.info small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: #d8b46a;
}
.actions {
  display: flex;
  gap: 8px;
  width: 100%;
}
.actions button {
  min-height: 44px;
  border-radius: 999px;
  font-size: 14px;
}
.enter {
  flex: 1;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
  border: 0;
  font-weight: 600;
}
.trash {
  padding: 0 16px;
  color: #ffb4a2;
}
.empty {
  margin-top: 40px;
  padding: 24px;
  text-align: center;
  border-radius: 18px;
  border: 1px dashed rgba(232, 200, 140, 0.35);
}
.empty p {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  opacity: 0.75;
}
.empty p:first-child {
  font-size: 17px;
  opacity: 1;
}
.error {
  margin: 20px 0 0;
  padding: 12px 14px;
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.5;
  color: #ffd0c4;
  background: rgba(120, 40, 25, 0.35);
}
.recover {
  display: block;
  min-height: 44px;
  margin: 24px auto 0;
  padding: 0 20px;
  border-radius: 999px;
  font-size: 13px;
  color: #e8cf9c;
  background: transparent;
}
.foot {
  margin: 28px 0 0;
  text-align: center;
  font-size: 12px;
  line-height: 1.6;
  opacity: 0.5;
}

@media (min-width: 560px) {
  li {
    flex-wrap: nowrap;
  }
  .actions {
    width: auto;
  }
  .enter {
    padding: 0 26px;
  }
}

.rise {
  animation: rise 1s cubic-bezier(0.2, 0.7, 0.2, 1) var(--d) both;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
@keyframes breathe {
  50% {
    opacity: 0.6;
    transform: scale(1.08);
  }
}
@keyframes float {
  15%,
  80% {
    opacity: 0.7;
  }
  to {
    transform: translate(18px, -130px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .rise,
  .light,
  .mote {
    animation: none;
  }
}
</style>
