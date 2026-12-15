<script setup>
import { computed, ref } from 'vue'
import { encodeQr, qrToSvg } from '../utils/qr.js'
import { qrToPngBlob, qrToSvgBlob, downloadBlob } from '../utils/qrFile.js'
import { copyText } from '../utils/clipboard.js'
import { isLocalLink } from '../utils/links.js'

// The QR code is computed from `url` alone, the very text shown in the field and copied by the
// button. Change the link and the code changes with it; they cannot get out of step.
const props = defineProps({
  url: { type: String, required: true },
  name: { type: String, default: '' }
})

const qr = computed(() => encodeQr(props.url))
const svg = computed(() => qrToSvg(qr.value))
const fileBase = computed(() => `${props.url.split('#')[0].split('/').filter(Boolean).pop()}-qr`)
const local = computed(() => isLocalLink(props.url))

const status = ref('')
let timer = null
function say(text) {
  status.value = text
  clearTimeout(timer)
  timer = setTimeout(() => (status.value = ''), 2200)
}

async function copy() {
  if (await copyText(props.url)) say('Havola nusxalandi')
  else window.prompt('Havolani nusxalang:', props.url)
}
async function savePng() {
  try {
    downloadBlob(await qrToPngBlob(qr.value), `${fileBase.value}.png`)
    say('PNG yuklab olindi')
  } catch (error) {
    say(error.message)
  }
}
function saveSvg() {
  downloadBlob(qrToSvgBlob(qr.value), `${fileBase.value}.svg`)
  say('SVG yuklab olindi')
}
</script>

<template>
  <div class="qr">
    <div class="code" role="img" :aria-label="`${name || 'Muzey'} havolasining QR-kodi`" v-html="svg"></div>
    <p class="hint">Telefon kamerasini QR-kodga qarating, muzey ochiladi.</p>

    <label class="link">
      <span>Muzey havolasi</span>
      <span class="field">
        <input type="text" readonly :value="url" @focus="$event.target.select()" />
        <button type="button" class="copy" @click="copy">Nusxalash</button>
      </span>
    </label>

    <div class="downloads">
      <button type="button" class="solid" @click="savePng">PNG yuklab olish</button>
      <button type="button" class="line" @click="saveSvg">SVG</button>
    </div>
    <p class="status" role="status" aria-live="polite">{{ status }}</p>

    <p v-if="local" class="warn">
      Bu havola faqat shu kompyuterning o'zida ochiladi. Telefon skanerlashi uchun sayt internetga
      joylangan bo'lishi kerak.
    </p>
  </div>
</template>

<style scoped>
.qr {
  text-align: center;
}
.code {
  width: min(240px, 100%);
  margin: 0 auto;
  padding: 10px;
  line-height: 0;
  border-radius: 16px;
  background: #fff; /* scanners need dark on light, whatever the page theme is */
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
}
.code :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}
.hint {
  margin: 12px 0 0;
  font-size: 13px;
  line-height: 1.5;
  opacity: 0.75;
}
.link {
  display: block;
  margin-top: 18px;
  text-align: left;
  font-size: 12px;
  color: #e8cf9c;
}
.field {
  display: flex;
  gap: 8px;
  margin-top: 6px;
}
.field input {
  flex: 1;
  min-width: 0;
  margin: 0;
  padding: 0 12px;
  height: 44px;
  font: inherit;
  font-size: 14px;
  color: #f6eee2;
  background: #2a201b;
  border: 1px solid rgba(232, 200, 140, 0.25);
  border-radius: 10px;
  text-overflow: ellipsis;
}
.field button,
.downloads button {
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  font-size: 14px;
  white-space: nowrap;
}
.copy {
  border-radius: 10px !important;
}
.downloads {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.solid {
  flex: 1;
  border: 0;
  font-weight: 600;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
}
.line {
  min-width: 76px;
}
.status {
  min-height: 20px;
  margin: 10px 0 0;
  font-size: 13px;
  color: #d8b46a;
}
.warn {
  margin: 6px 0 0;
  padding: 10px 12px;
  text-align: left;
  font-size: 12px;
  line-height: 1.5;
  color: #ffd9a0;
  border-radius: 10px;
  background: rgba(150, 100, 30, 0.25);
}
</style>
