<script setup>
import { ref } from 'vue'
import { copyText } from '../utils/clipboard.js'
import { downloadBlob } from '../utils/qrFile.js'

// Shown once. The code is not kept anywhere in the browser, so the author has to keep it.
const props = defineProps({
  code: { type: String, required: true }, // the recovery code
  museumName: { type: String, default: '' },
  link: { type: String, default: '' },
  title: { type: String, default: 'Tiklash kodini saqlang' }
})
const emit = defineEmits(['done'])

const saved = ref(false)
const note = ref('')

async function copy() {
  note.value = (await copyText(props.code)) ? 'Nusxalandi' : ''
  if (!note.value) window.prompt('Kodni nusxalang:', props.code)
}
function download() {
  const text = [
    `Muzey: ${props.museumName}`,
    ...(props.link ? [`Havola: ${props.link}`] : []),
    `Tiklash kodi: ${props.code}`,
    '',
    "Bu kod muzeyni tahrirlash huquqini qayta tiklaydi (brauzer yoki telefon yo'qolsa).",
    'Uni begonalarga bermang. Har bir tiklashdan keyin yangi kod beriladi.'
  ].join('\n')
  downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'muzey-tiklash-kodi.txt')
  note.value = 'Fayl yuklab olindi'
}
</script>

<template>
  <div class="backdrop">
    <div class="sheet" role="alertdialog" aria-modal="true" aria-labelledby="rc-title">
      <span class="grip" aria-hidden="true"></span>
      <h2 id="rc-title">{{ title }}</h2>
      <p class="lead">
        Telefon yoki brauzer yo'qolsa, muzeyni faqat shu kod bilan qaytarib olasiz. Kod bu yerda
        <strong>faqat bir marta</strong> ko'rsatiladi va hech qayerda saqlanmaydi.
      </p>
      <p class="code" translate="no">{{ code }}</p>
      <div class="row">
        <button type="button" @click="copy">Nusxalash</button>
        <button type="button" @click="download">Faylga saqlash</button>
      </div>
      <p class="note" role="status">{{ note }}</p>
      <label class="check">
        <input v-model="saved" type="checkbox" />
        <span>Kodni xavfsiz joyga saqladim</span>
      </label>
      <button type="button" class="go" :disabled="!saved" @click="emit('done')">Davom etish</button>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(8, 5, 4, 0.8);
  backdrop-filter: blur(6px);
}
.sheet {
  width: 100%;
  max-width: 440px;
  max-height: 94dvh;
  overflow-y: auto;
  padding: 10px 22px calc(22px + env(safe-area-inset-bottom));
  border-radius: 22px 22px 0 0;
  background: linear-gradient(180deg, #261b15, #1b1512);
  border: 1px solid rgba(232, 200, 140, 0.3);
  border-bottom: 0;
  text-align: center;
}
.grip {
  display: block;
  width: 40px;
  height: 4px;
  margin: 0 auto 14px;
  border-radius: 2px;
  background: rgba(232, 200, 140, 0.35);
}
h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 400;
}
.lead {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.6;
  opacity: 0.8;
}
.code {
  margin: 18px 0 0;
  padding: 16px 8px;
  font: 600 clamp(19px, 6vw, 24px) / 1.2 ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  letter-spacing: 0.08em;
  color: #f1d9a2;
  background: #2a201b;
  border: 1px dashed rgba(232, 200, 140, 0.55);
  border-radius: 14px;
  user-select: all;
  -webkit-user-select: all;
  overflow-wrap: anywhere;
}
.row {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.row button {
  flex: 1;
  min-height: 46px;
  border-radius: 999px;
  font-size: 14px;
}
.note {
  min-height: 20px;
  margin: 8px 0 0;
  font-size: 13px;
  color: #d8b46a;
}
.check {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 8px;
  font-size: 14px;
  cursor: pointer;
}
.check input {
  width: 20px;
  height: 20px;
  accent-color: #c59a52;
}
.go {
  width: 100%;
  min-height: 52px;
  margin-top: 14px;
  border: 0;
  border-radius: 999px;
  font-size: 16px;
  font-weight: 600;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
}
.go:disabled {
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
