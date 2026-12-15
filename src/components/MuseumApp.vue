<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import MuseumScene from './MuseumScene.vue'
import VirtualJoystick from './VirtualJoystick.vue'
import MusicPlayer from './MusicPlayer.vue'
import WelcomeScreen from './WelcomeScreen.vue'
import MemoryCard from './MemoryCard.vue'
import GalleryManager from './GalleryManager.vue'
import PictureViewer from './PictureViewer.vue'
import ShareDialog from './ShareDialog.vue'
import RecoveryCodeDialog from './RecoveryCodeDialog.vue'
import { useMusic, releaseMusic } from '../composables/useMusic.js'
import { useEntryMusic } from '../composables/useEntryMusic.js'
import { useKeyboard } from '../composables/useKeyboard.js'
import { useGallery } from '../composables/useGallery.js'
import { useBackButton } from '../composables/useBackButton.js'
import { ALLOW_EDITING, INTRO_MS } from '../data/settings.js'
import { museumLink, editLink, siteUrl } from '../utils/links.js'
import { rememberMuseum } from '../utils/mine.js'
import * as api from '../utils/api.js'
import * as localStore from '../utils/localStore.js'
import { useRouter } from 'vue-router'

const props = defineProps({
  museum: { type: Object, required: true }, // from the server: { code, name, samples, welcome, music }
  records: { type: Array, required: true }, // its pictures
  ownerKey: { type: String, default: '' },
  canEdit: { type: Boolean, default: false },
  standalone: { type: Boolean, default: false } // serverless site: the museum lives in this browser
})
const emit = defineEmits(['exit', 'refresh'])
const router = useRouter()

const phase = ref('welcome') // welcome → entering → inside
const ready = ref(false)
const scene = ref(null)
const nearSlot = ref(-1)
const managing = ref(false)
const editId = ref(null)
const viewId = ref(null)
// Chosen once: this component is rebuilt for every museum (see App.vue).
const { code } = props.museum
const editable = ALLOW_EDITING && props.canEdit // only the owner sees the editing buttons
const store = props.standalone ? localStore : api
const music = useMusic(code, { music: props.museum.music, key: props.ownerKey, store })
useEntryMusic(music)
const gallery = useGallery({ ...props.museum, key: props.ownerKey }, props.records, store)
const { welcome, pictures, name, author } = gallery
const shareUrl = props.standalone ? `${siteUrl()}/` : museumLink(code)
const editUrl = props.ownerKey ? editLink(code, props.ownerKey) : ''
const sharing = ref(false)
const recoveryCode = ref('') // a new recovery code, shown once

// The author's access tools. Every one of them is checked again by the server.
const access = {
  async rotate() {
    const key = await api.rotateKey(code, props.ownerKey)
    rememberMuseum({ code, name: name.value, key })
    emit('refresh') // reopen the museum with the new key
  },
  async recovery() {
    recoveryCode.value = await api.newRecoveryCode(code, props.ownerKey)
  }
}
const nearby = computed(() => pictures.value.find((p) => p.slot === nearSlot.value) ?? null)

// Read every frame by the 3D loop, so deliberately not reactive.
let stick = { x: 0, y: 0 }
let keys = { x: 0, y: 0 }
let introTimer = null
const panelOpen = () => managing.value || viewId.value !== null || sharing.value
const walking = () => phase.value === 'inside' && !panelOpen()
const getInput = () => {
  if (!walking()) return { x: 0, y: 0 }
  return stick.x || stick.y ? stick : keys
}
useKeyboard((value) => (keys = value), walking)
useBackButton(panelOpen, () => {
  managing.value = false
  viewId.value = null
  sharing.value = false
})

function enter() {
  music.play() // inside the tap; if still blocked, a Start Music button appears
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const duration = calm ? 0 : INTRO_MS
  phase.value = 'entering'
  scene.value.enter(duration)
  introTimer = setTimeout(() => (phase.value = 'inside'), duration)
}

function openManager(id = null) {
  viewId.value = null
  editId.value = id
  stick = { x: 0, y: 0 }
  managing.value = true
}

function openShare() {
  stick = { x: 0, y: 0 }
  sharing.value = true
}

function openViewer(id) {
  stick = { x: 0, y: 0 }
  viewId.value = id
}

onMounted(async () => {
  await music.init()
  ready.value = true
})

// The browser tab always says the site's name, whichever museum is open.
const previousTitle = document.title
document.title = 'SEN UCHUN MUZEY'
// Texts typed just before leaving are still sent.
window.addEventListener('pagehide', gallery.flush)
onBeforeUnmount(() => {
  clearTimeout(introTimer)
  window.removeEventListener('pagehide', gallery.flush)
  gallery.flush()
  releaseMusic() // leaving the museum also leaves its song behind
  document.title = previousTitle
})
</script>

<template>
  <div class="app">
    <MuseumScene
      ref="scene"
      :pictures="pictures"
      :get-input="getInput"
      :paused="panelOpen()"
      @near="nearSlot = $event"
    />

    <Transition name="fade">
      <div v-if="phase === 'inside'" class="hud">
        <header class="title">
          <div class="row">
            <button v-if="!standalone" class="back" @click="emit('exit')">‹ Muzeylar</button>
            <button class="back" aria-label="QR-kod va havola" @click="openShare">QR · Ulashish</button>
          </div>
          <h1>{{ name }}</h1>
          <p class="hint touch">Yurish: joystik · Qarash: suring · Yaqinlashtirish: ikki barmoq</p>
          <p class="hint mouse">
            Yurish: WASD yoki strelkalar · Qarash: sichqoncha bilan suring · Masshtab: g'ildirak
          </p>
        </header>
        <div v-if="!pictures.length" class="empty">
          <p>Bu muzey hozircha bo'sh.</p>
          <button v-if="editable" @click="openManager('new')">＋ Birinchi suratni qo'shish</button>
        </div>
        <button v-if="editable" class="edit" aria-label="Suratlarni boshqarish" @click="openManager()">
          ✎
        </button>
        <MusicPlayer
          :music="music.state"
          :editable="editable"
          @play="music.play()"
          @pause="music.pause()"
          @volume="music.setVolume($event)"
          @replace="music.replace($event)"
          @restore="music.restoreDefault()"
        />
        <VirtualJoystick @move="stick = $event" />
        <MemoryCard
          :memory="nearby"
          :editable="editable"
          @view="openViewer"
          @edit="openManager"
        />
      </div>
    </Transition>

    <Transition name="bars">
      <div v-if="phase === 'entering'" class="letterbox" aria-hidden="true"><i></i><i></i></div>
    </Transition>

    <Transition name="cinema">
      <WelcomeScreen
        v-if="phase === 'welcome'"
        :welcome="welcome"
        :title="name"
        :author="author"
        :ready="ready"
        :standalone="standalone"
        @enter="enter"
        @exit="emit('exit')"
      />
    </Transition>

    <ShareDialog
      v-if="sharing"
      :url="shareUrl"
      :name="name"
      :recoverable="!canEdit"
      :local="standalone"
      @close="sharing = false"
      @recover="router.push({ path: '/', query: { tiklash: code } })"
    />
    <RecoveryCodeDialog
      v-if="recoveryCode"
      :code="recoveryCode"
      :museum-name="name"
      :link="shareUrl"
      title="Yangi tiklash kodi"
      @done="recoveryCode = ''"
    />

    <PictureViewer
      v-if="viewId"
      :pictures="pictures"
      :start-id="viewId"
      :editable="editable"
      @close="viewId = null"
      @edit="openManager"
    />

    <GalleryManager
      v-if="managing"
      :gallery="gallery"
      :pictures="pictures"
      :welcome="welcome"
      :museum-name="name"
      :share-url="shareUrl"
      :edit-url="editUrl"
      :access="access"
      :start-id="editId"
      :local="standalone"
      @close="managing = false"
    />
  </div>
</template>

<style scoped>
.empty {
  position: absolute;
  left: 50%;
  bottom: 34%;
  width: min(300px, calc(100vw - 40px));
  transform: translateX(-50%);
  padding: 16px;
  text-align: center;
  border-radius: 16px;
  background: rgba(27, 21, 18, 0.84);
  border: 1px solid rgba(232, 200, 140, 0.35);
}
.empty p {
  margin: 0 0 12px;
  font-size: 14px;
  opacity: 0.85;
}
.empty button {
  min-height: 44px;
  padding: 0 20px;
  border-radius: 999px;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
}
</style>
