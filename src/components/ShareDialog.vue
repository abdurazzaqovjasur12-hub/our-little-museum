<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import MuseumQr from './MuseumQr.vue'

defineProps({
  url: { type: String, required: true },
  name: { type: String, default: '' },
  recoverable: { type: Boolean, default: false }, // offer "I am the author" to people who cannot edit
  local: { type: Boolean, default: false } // the pictures live in this browser, so the link does not carry them
})
const emit = defineEmits(['close', 'recover'])
const closeButton = ref(null)

const onKey = (event) => event.key === 'Escape' && emit('close')
onMounted(() => {
  window.addEventListener('keydown', onKey)
  closeButton.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="share-title">
      <span class="grip" aria-hidden="true"></span>
      <header>
        <div>
          <h2 id="share-title">{{ local ? 'Saytni ulashish' : 'Muzeyni ulashish' }}</h2>
          <p v-if="name && !local">{{ name }}</p>
        </div>
        <button ref="closeButton" type="button" class="close" aria-label="Yopish" @click="emit('close')">✕</button>
      </header>
      <p v-if="local" class="note">
        Bu havolani ochgan odam <strong>o'zining bo'sh muzeyini</strong> ko'radi: sizning suratlaringiz faqat shu
        brauzerda saqlanadi. Muzeyingizni yuborish uchun ✎ → “Zaxira nusxa” → “Faylga saqlash” ni bosing va
        faylni jo'nating. U odam faylni saytda “Fayldan yuklash” orqali ochadi.
      </p>
      <MuseumQr :url="url" :name="name" />
      <button v-if="recoverable" type="button" class="author" @click="emit('recover')">
        Muallifmisiz? Tahrirlash huquqini tiklash
      </button>
    </div>
  </div>
</template>

<style scoped>
.note {
  margin: 12px 0;
  font-size: 13px;
  line-height: 1.5;
  opacity: 0.85;
}
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(8, 5, 4, 0.72);
  backdrop-filter: blur(6px);
  animation: fade 0.25s ease both;
}
.sheet {
  width: 100%;
  max-width: 420px;
  max-height: 94dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 10px 20px calc(20px + env(safe-area-inset-bottom));
  border-radius: 22px 22px 0 0;
  background: linear-gradient(180deg, #261b15, #1b1512);
  border: 1px solid rgba(232, 200, 140, 0.3);
  border-bottom: 0;
  box-shadow: 0 -20px 60px rgba(0, 0, 0, 0.5);
  animation: lift 0.38s cubic-bezier(0.2, 0.8, 0.2, 1) both;
}
.grip {
  display: block;
  width: 40px;
  height: 4px;
  margin: 0 auto 12px;
  border-radius: 2px;
  background: rgba(232, 200, 140, 0.35);
}
header {
  display: flex;
  gap: 12px;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 16px;
  text-align: left;
}
h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 400;
}
header p {
  margin: 4px 0 0;
  font-size: 13px;
  color: #d8b46a;
  overflow-wrap: anywhere;
}
.author {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 6px;
  font-size: 13px;
  color: #e8cf9c;
  background: transparent;
  border-color: transparent;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.close {
  flex: none;
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 50%;
}
@media (min-width: 560px) {
  .backdrop {
    align-items: center;
  }
  .sheet {
    padding-bottom: 22px;
    border-radius: 22px;
    border-bottom: 1px solid rgba(232, 200, 140, 0.3);
  }
  .grip {
    display: none;
  }
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
@keyframes lift {
  from {
    opacity: 0;
    transform: translateY(40px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .backdrop,
  .sheet {
    animation: none;
  }
}
</style>
