<script setup>
import { reactive, ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { LIMITS } from '../utils/content.js'

const props = defineProps({
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' }
})
const emit = defineEmits(['create', 'close'])

const form = reactive({ name: '', author: '', message: '', quote: '', samples: false })
const nameInput = ref(null)
const ready = computed(() => form.name.trim().length > 0)

function submit() {
  if (ready.value && !props.busy) emit('create', { ...form })
}
function onKey(event) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  // On a phone the keyboard would cover half of the form, so only focus with a mouse.
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) nameInput.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <form
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-title"
      @submit.prevent="submit"
    >
      <span class="grip" aria-hidden="true"></span>
      <header>
        <div>
          <h2 id="create-title">Yangi muzey</h2>
          <p>O'z suratlaringiz, xatlaringiz va musiqangiz bilan alohida muzey.</p>
        </div>
        <button type="button" class="close" aria-label="Yopish" @click="emit('close')">✕</button>
      </header>

      <label>
        <span class="label">Muzey nomi <em>majburiy</em></span>
        <input
          ref="nameInput"
          v-model="form.name"
          type="text"
          :maxlength="LIMITS.name"
          placeholder="Masalan: Bizning xotiralar"
          autocomplete="off"
          enterkeyhint="done"
        />
        <small>{{ form.name.length }} / {{ LIMITS.name }}</small>
      </label>

      <label>
        <span class="label">Muallif ismi</span>
        <input
          v-model="form.author"
          type="text"
          :maxlength="LIMITS.name"
          placeholder="Kirish ekranida ko'rinadi (ixtiyoriy)"
          autocomplete="off"
        />
      </label>

      <label>
        <span class="label">Salomlashuv matni</span>
        <textarea
          v-model="form.message"
          rows="2"
          :maxlength="LIMITS.message"
          placeholder="Kirish ekranida ko'rinadi. Bo'sh qoldirsangiz, standart matn qo'yiladi."
        ></textarea>
      </label>

      <label>
        <span class="label">Asosiy iqtibos</span>
        <textarea
          v-model="form.quote"
          rows="2"
          :maxlength="LIMITS.quote"
          placeholder="Eng yaxshi ko'rgan so'zlaringiz (ixtiyoriy)"
        ></textarea>
      </label>

      <label class="switch">
        <input v-model="form.samples" type="checkbox" />
        <i aria-hidden="true"></i>
        <span>
          Namuna suratlar bilan boshlash
          <small>Bo'sh qolmasligi uchun 15 ta rasmli ramka. Keyin o'zingiznikiga almashtirasiz.</small>
        </span>
      </label>

      <p class="note">
        Yaratgan odam muzeyning muallifi bo'ladi va faqat u tahrirlay oladi. Boshqalar faqat tomosha qiladi.
        Muzeyga noyob havola va tiklash kodi beriladi.
      </p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <footer>
        <button type="button" class="ghost" @click="emit('close')">Bekor qilish</button>
        <button type="submit" class="primary" :disabled="!ready || busy">
          {{ busy ? 'Yaratilmoqda…' : 'Muzeyni yaratish' }}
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
  animation: fade 0.25s ease both;
}
.sheet {
  position: relative;
  width: 100%;
  max-width: 480px;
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
}
h2 {
  margin: 0;
  font-size: 24px;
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
  border-radius: 50%;
  padding: 0;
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
.label em {
  margin-left: 6px;
  font-size: 11px;
  font-style: normal;
  opacity: 0.6;
}
input[type='text'],
textarea {
  display: block;
  width: 100%;
  margin-top: 6px;
  padding: 12px 14px;
  font: inherit;
  font-size: 16px; /* smaller text makes iPhones zoom in */
  color: #f6eee2;
  background: #2a201b;
  border: 1px solid rgba(232, 200, 140, 0.25);
  border-radius: 12px;
}
textarea {
  resize: none;
  line-height: 1.45;
}
input::placeholder,
textarea::placeholder {
  color: rgba(246, 238, 226, 0.38);
}
label > small {
  display: block;
  margin-top: 4px;
  text-align: right;
  font-size: 11px;
  opacity: 0.5;
}

.switch {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  cursor: pointer;
}
.switch input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.switch i {
  position: relative;
  flex: none;
  width: 46px;
  height: 28px;
  margin-top: 1px;
  border-radius: 999px;
  background: #3a2d25;
  border: 1px solid rgba(232, 200, 140, 0.3);
  transition: background 0.2s;
}
.switch i::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #f6eee2;
  transition: transform 0.2s;
}
.switch input:checked + i {
  background: #c59a52;
}
.switch input:checked + i::after {
  transform: translateX(18px);
}
.switch input:focus-visible + i {
  outline: 2px solid #ffe0a3;
  outline-offset: 2px;
}
.switch span {
  font-size: 14px;
  line-height: 1.4;
}
.switch span small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  opacity: 0.6;
}
.error {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.5;
  color: #ffd0c4;
  background: rgba(120, 40, 25, 0.35);
}
.note {
  margin: 16px 0 0;
  font-size: 12px;
  opacity: 0.55;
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
  padding: 0 14px;
}
.primary {
  flex: 2;
  padding: 0 14px;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
  border: 0;
  font-weight: 600;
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
