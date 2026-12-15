<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import PictureForm from './PictureForm.vue'
import MuseumQr from './MuseumQr.vue'
import { LIMITS } from '../utils/content.js'
import { copyText } from '../utils/clipboard.js'
import { slotName } from '../three/slots.js'
import { paintingUrl } from '../three/textures.js'

const props = defineProps({
  gallery: { type: Object, required: true }, // the useGallery() object
  pictures: { type: Array, required: true },
  welcome: { type: Object, required: true },
  museumName: { type: String, default: '' },
  shareUrl: { type: String, default: '' }, // the museum's public link
  editUrl: { type: String, default: '' }, // the secret link that gives the right to edit
  access: { type: Object, default: () => ({}) }, // { rotate(), recovery() } for the author
  startId: { type: String, default: null },
  local: { type: Boolean, default: false } // serverless site: the museum lives in this browser
})
const emit = defineEmits(['close'])
const copied = ref('')
const reveal = ref(false) // the edit link is hidden until asked for

const target = ref(props.startId) // null = list, 'new' = add, otherwise a picture id
const editing = computed(() => props.pictures.find((p) => p.id === target.value) ?? null)
const picker = ref(null)
const status = ref('')
const busy = ref(false)

const welcomeFields = [
  ['message', 'Salomlashuv matni'],
  ['quote', 'Asosiy iqtibos'],
  ['subquote', 'Qisqa iqtibos']
]
const thumbs = computed(() =>
  Object.fromEntries(props.pictures.map((p) => [p.id, p.thumbSrc ?? paintingUrl(p.art ?? 0)]))
)

async function run(action, success) {
  busy.value = true
  status.value = ''
  try {
    await action()
    status.value = success
  } catch (problem) {
    status.value = problem.message
  }
  busy.value = false
}

function saveAuthor(event) {
  run(() => props.gallery.setAuthor(event.target.value), 'Muallif ismi saqlandi.')
}
function rotate() {
  const ok = window.confirm(
    "Tahrirlash tokeni almashtirilsinmi?\nEski tahrirlash havolalari darhol ishlamay qoladi. Boshqa qurilmalar uchun yangi havolani qayta yuborasiz."
  )
  if (ok) run(() => props.access.rotate(), 'Token almashtirildi.')
}
function newRecovery() {
  const ok = window.confirm('Yangi tiklash kodi yaratilsinmi? Eski kod ishlamay qoladi.')
  if (ok) run(() => props.access.recovery(), 'Yangi tiklash kodi yaratildi.')
}

function destroy(picture) {
  if (window.confirm(`“${picture.title}” surati o'chirilsinmi?`)) {
    run(() => props.gallery.deletePicture(picture.id), "Surat o'chirildi.")
  }
}
function pickFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (file && window.confirm('Hozirgi muzey fayldagisi bilan almashtiriladi. Davom etilsinmi?')) {
    run(() => props.gallery.importFile(file), 'Fayldan yuklandi.')
  }
}
function reset() {
  if (window.confirm("Qo'shgan suratlaringiz va barcha o'zgarishlar o'chadi. Davom etilsinmi?")) {
    run(() => props.gallery.reset(), 'Asl holiga qaytarildi.')
  }
}
function rename(event) {
  const value = event.target.value.trim()
  if (value) run(() => props.gallery.rename(value), 'Nom saqlandi.')
  else event.target.value = props.museumName // a museum always has a name
}
async function copy(which, text) {
  if (!(await copyText(text))) window.prompt('Nusxalang:', text)
  copied.value = which
  setTimeout(() => copied.value === which && (copied.value = ''), 2000)
}
function onKey(event) {
  if (event.key !== 'Escape') return
  if (target.value) target.value = null
  else emit('close')
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="manager" role="dialog" aria-label="Suratlarni boshqarish">
    <header>
      <h2>Suratlar</h2>
      <button @click="emit('close')">Yopish</button>
    </header>

    <div class="body">
      <p v-if="gallery.storageError.value" class="status" role="alert">
        {{ gallery.storageError.value }}
      </p>

      <PictureForm
        v-if="target"
        :key="target"
        :picture="editing"
        :pictures="pictures"
        :save="gallery.savePicture"
        :remove="gallery.deletePicture"
        @done="target = null"
      />

      <template v-else>
        <button class="primary wide" @click="target = 'new'">＋ Surat qo'shish</button>
        <p v-if="status" class="status" role="status">{{ status }}</p>

        <p v-if="local" class="note">
          Suratlaringiz faqat shu brauzerda saqlanadi, ularni boshqalar ko'rmaydi.
        </p>
        <p v-if="!pictures.length">Muzeyda hozircha surat yo'q.</p>
        <ul>
          <li v-for="picture in pictures" :key="picture.id">
            <img :src="thumbs[picture.id]" alt="" />
            <div>
              <strong>{{ picture.title || 'Nomsiz' }}</strong>
              <small>{{ slotName(picture.slot) }}{{ picture.sample ? ' · namuna' : '' }}</small>
              <div class="actions">
                <button @click="target = picture.id">Tahrirlash</button>
                <button class="danger" :disabled="busy" @click="destroy(picture)">O'chirish</button>
              </div>
            </div>
          </li>
        </ul>

        <details>
          <summary>Muzey nomi va kirish ekrani matnlari</summary>
          <label>
            Muzey nomi
            <input type="text" :maxlength="LIMITS.name" :value="museumName" @change="rename" />
          </label>
          <label>
            Muallif ismi
            <input type="text" :maxlength="LIMITS.name" :value="gallery.author.value" @change="saveAuthor" />
          </label>
          <label v-for="[field, label] in welcomeFields" :key="field">
            {{ label }}
            <textarea
              rows="3"
              :maxlength="LIMITS[field]"
              :value="welcome[field]"
              @input="gallery.updateWelcome(field, $event.target.value)"
            ></textarea>
          </label>
        </details>

        <details v-if="!local">
          <summary>Havola va tahrirlash huquqi</summary>
          <p class="note">
            Bu muzeyning noyob havolasi. Uni ochgan hamma aynan shu muzeyni ko'radi, lekin
            o'zgartira olmaydi.
          </p>
          <MuseumQr :url="shareUrl" :name="museumName" />
          <template v-if="editUrl">
            <p class="note">
              <strong class="warn">Maxfiy tahrirlash havolasi (token).</strong> Uni ochgan brauzer
              muzeyni tahrirlay oladi. Boshqa qurilmada tahrirlash uchun o'zingizga yuboring, begonalarga
              bermang. Ochiq havolada va QR-kodda token yo'q.
            </p>
            <label>
              Tahrirlash havolasi
              <input
                :type="reveal ? 'text' : 'password'"
                readonly
                autocomplete="off"
                :value="editUrl"
                @focus="$event.target.select()"
              />
            </label>
            <div class="actions">
              <button @click="reveal = !reveal">{{ reveal ? 'Yashirish' : "Ko'rsatish" }}</button>
              <button @click="copy('edit', editUrl)">
                {{ copied === 'edit' ? 'Nusxalandi ✓' : 'Nusxalash' }}
              </button>
            </div>
            <p class="note">
              Havola oshkor bo'lib qolgan bo'lsa, tokenni almashtiring. Telefon yo'qolsa, tiklash kodi
              bilan muzeyni qaytarib olasiz.
            </p>
            <div class="actions">
              <button class="danger" :disabled="busy" @click="rotate">Tokenni almashtirish</button>
              <button :disabled="busy" @click="newRecovery">Yangi tiklash kodi</button>
            </div>
          </template>
        </details>

        <details>
          <summary>Zaxira nusxa</summary>
          <p v-if="local" class="note">
            Brauzer ma'lumotlari tozalansa, muzey ham o'chadi (iPhone'da Safari uzoq ochilmagan sayt ma'lumotini
            o'zi o'chirishi mumkin). Shuning uchun faylga saqlab qo'ying. Faylda suratlar va matnlar bo'ladi, musiqa
            va muzey nomi bo'lmaydi. Uni boshqa qurilmada yoki boshqa odam “Fayldan yuklash” orqali ochadi.
          </p>
          <p v-else class="note">
            Muzey serverda saqlanadi. Baribir zaxira nusxa olib qo'ysangiz, uni "Fayldan yuklash" orqali
            istalgan muzeyga qayta tiklash mumkin.
          </p>
          <div class="actions">
            <button :disabled="busy" @click="run(gallery.exportFile, 'Fayl tayyorlandi.')">
              Faylga saqlash
            </button>
            <button :disabled="busy" @click="picker.click()">Fayldan yuklash</button>
            <button class="danger" :disabled="busy" @click="reset">Asl holiga qaytarish</button>
            <input ref="picker" type="file" accept=".json,application/json" hidden @change="pickFile" />
          </div>
        </details>
      </template>
    </div>
  </div>
</template>

<style scoped>
.manager {
  position: absolute;
  inset: 0;
  z-index: 20;
  overflow-y: auto;
  overscroll-behavior: contain;
  background: #16100d;
}
header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(12px + env(safe-area-inset-top)) 16px 12px;
  background: #1b1512;
  border-bottom: 1px solid rgba(232, 200, 140, 0.25);
}
h2 {
  margin: 0;
  font-size: 22px;
  font-weight: 400;
}
.body {
  max-width: 560px;
  margin: auto;
  padding: 16px 16px calc(40px + env(safe-area-inset-bottom));
}
.wide {
  width: 100%;
  min-height: 50px;
}
ul {
  margin: 16px 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid rgba(232, 200, 140, 0.15);
}
li img {
  width: 76px;
  height: 76px;
  flex: none;
  object-fit: cover;
  border-radius: 8px;
}
li > div {
  flex: 1;
  min-width: 0;
}
strong {
  display: block;
  font-weight: 400;
  overflow-wrap: anywhere;
}
small {
  color: #d8b46a;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
details {
  margin-top: 14px;
}
summary {
  padding: 10px 0;
  cursor: pointer;
  color: #e8cf9c;
}
.note {
  font-size: 14px;
  line-height: 1.5;
  opacity: 0.8;
}
code {
  overflow-wrap: anywhere;
}
.warn {
  display: inline;
  color: #ffd9a0;
}
.status {
  color: #e8cf9c;
  font-size: 14px;
}
</style>
