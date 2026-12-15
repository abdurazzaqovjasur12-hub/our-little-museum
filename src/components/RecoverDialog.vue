<script setup>
import { reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { findCode } from '../utils/codes.js'

const props = defineProps({
  initial: { type: String, default: '' },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' }
})
const emit = defineEmits(['recover', 'close'])

const form = reactive({ museum: props.initial, recovery: '' })
const code = computed(() => findCode(form.museum))
const ready = computed(() => code.value && form.recovery.replace(/[^A-Za-z0-9]/g, '').length >= 16)

function submit() {
  if (ready.value && !props.busy) emit('recover', { code: code.value, recoveryCode: form.recovery })
}
const onKey = (event) => event.key === 'Escape' && emit('close')
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <form class="sheet" role="dialog" aria-modal="true" aria-labelledby="rec-title" @submit.prevent="submit">
      <span class="grip" aria-hidden="true"></span>
      <header>
        <div>
          <h2 id="rec-title">Tahrirlash huquqini tiklash</h2>
          <p>Muzeyni yaratganingizda berilgan tiklash kodi kerak bo'ladi.</p>
        </div>
        <button type="button" class="close" aria-label="Yopish" @click="emit('close')">✕</button>
      </header>

      <label>
        <span class="label">Muzey havolasi yoki kodi</span>
        <input v-model="form.museum" type="text" placeholder="sen-uchun-muzey-a7k92" autocomplete="off" autocapitalize="none" />
        <small v-if="form.museum && !code" class="bad">Havola yoki kod tanilmadi.</small>
      </label>
      <label>
        <span class="label">Tiklash kodi</span>
        <input
          v-model="form.recovery"
          type="text"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
      </label>

      <p class="note">
        Tiklangach eski tahrirlash havolalari ishlamay qoladi va sizga yangi tiklash kodi beriladi.
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <footer>
        <button type="button" class="ghost" @click="emit('close')">Bekor qilish</button>
        <button type="submit" class="primary" :disabled="!ready || busy">
          {{ busy ? 'Tekshirilmoqda…' : 'Tiklash' }}
        </button>
      </footer>
    </form>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(8, 5, 4, 0.72);
  backdrop-filter: blur(6px);
}
.sheet {
  width: 100%;
  max-width: 460px;
  max-height: 94dvh;
  overflow-y: auto;
  padding: 10px 20px calc(20px + env(safe-area-inset-bottom));
  border-radius: 22px 22px 0 0;
  background: linear-gradient(180deg, #261b15, #1b1512);
  border: 1px solid rgba(232, 200, 140, 0.3);
  border-bottom: 0;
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
}
h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 400;
}
header p {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  opacity: 0.7;
}
.close {
  flex: none;
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 50%;
}
label {
  display: block;
  margin-top: 16px;
}
.label {
  display: block;
  font-size: 13px;
  color: #e8cf9c;
}
input[type='text'] {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 12px 14px;
  font: inherit;
  font-size: 16px;
  color: #f6eee2;
  background: #2a201b;
  border: 1px solid rgba(232, 200, 140, 0.25);
  border-radius: 12px;
}
input::placeholder {
  color: rgba(246, 238, 226, 0.35);
}
.bad {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #ffb4a2;
}
.note {
  margin: 16px 0 0;
  font-size: 12px;
  line-height: 1.5;
  opacity: 0.6;
}
.error {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
  color: #ffd0c4;
  background: rgba(120, 40, 25, 0.35);
}
footer {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}
footer button {
  min-height: 50px;
  border-radius: 999px;
  font-size: 15px;
}
.ghost {
  flex: 1;
}
.primary {
  flex: 2;
  border: 0;
  font-weight: 600;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
}
.primary:disabled {
  opacity: 0.4;
  cursor: default;
}
@media (min-width: 560px) {
  .backdrop {
    align-items: center;
  }
  .sheet {
    border-radius: 22px;
    border-bottom: 1px solid rgba(232, 200, 140, 0.3);
  }
  .grip {
    display: none;
  }
}
</style>
