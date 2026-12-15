<script setup>
import { ref, reactive, computed, onBeforeUnmount } from 'vue'
import { ACCEPT, processImage } from '../utils/image.js'
import { LIMITS } from '../utils/content.js'
import { FRAME_STYLES, DEFAULT_FRAME } from '../data/frameStyles.js'
import { SLOTS, WALLS } from '../three/slots.js'
import { paintingUrl } from '../three/textures.js'

const props = defineProps({
  picture: { type: Object, default: null }, // null when adding
  pictures: { type: Array, required: true },
  save: { type: Function, required: true },
  remove: { type: Function, required: true }
})
const emit = defineEmits(['done'])

// A new picture starts on an empty place, or else on a sample's.
function firstPlace() {
  const used = new Set(props.pictures.map((p) => p.slot))
  const empty = SLOTS.findIndex((_, slot) => !used.has(slot))
  if (empty >= 0) return empty
  return props.pictures.find((p) => p.sample)?.slot ?? -1
}

const draft = reactive({
  id: props.picture?.id,
  title: props.picture?.title ?? '',
  date: props.picture?.date ?? '',
  quote: props.picture?.quote ?? '',
  frame: props.picture?.frame ?? DEFAULT_FRAME,
  slot: props.picture?.slot ?? firstPlace()
})
const full = !props.picture && draft.slot < 0

const picker = ref(null)
const files = ref(null) // newly chosen { photo, thumb }
const previewUrl = ref('')
const busy = ref(false)
const error = ref('')

const shownImage = computed(() => {
  if (previewUrl.value) return previewUrl.value
  if (!props.picture) return ''
  return props.picture.src ?? paintingUrl(props.picture.art ?? 0)
})
const frameStyle = computed(() => {
  const style = FRAME_STYLES[draft.frame]
  return { borderColor: style.color, background: style.mat, borderWidth: `${Math.round(style.bar * 80)}px` }
})

// Kept apart from draft.slot so that a wall with no free place stays selected.
const wall = ref(SLOTS[draft.slot]?.wall ?? WALLS[0])
function chooseWall() {
  draft.slot = places(wall.value).find((p) => !p.disabled)?.slot ?? -1
}

function places(name) {
  return SLOTS.map((s, slot) => ({ ...s, slot }))
    .filter((s) => s.wall === name)
    .map(({ slot, place }) => {
      const other = props.pictures.find((p) => p.slot === slot && p.id !== draft.id)
      let note = "bo'sh"
      if (other && props.picture) note = `almashadi: ${other.title}`
      else if (other?.sample) note = 'namuna o\'rniga'
      else if (other) note = `band: ${other.title}`
      else if (props.picture?.slot === slot) note = 'hozirgi joyi'
      return { slot, label: `${place} (${note})`, disabled: Boolean(other && !other.sample && !props.picture) }
    })
}

function clearPreview() {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

async function choose(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  busy.value = true
  error.value = ''
  try {
    files.value = await processImage(file)
    clearPreview()
    previewUrl.value = URL.createObjectURL(files.value.photo)
  } catch (problem) {
    error.value = problem.message
  }
  busy.value = false
}

async function run(action) {
  busy.value = true
  error.value = ''
  try {
    await action()
    emit('done')
  } catch (problem) {
    error.value = problem.message
  }
  busy.value = false
}

const submit = () =>
  run(() => props.save({ ...draft, title: draft.title.trim(), quote: draft.quote.trim(), ...files.value }))

function destroy() {
  if (window.confirm(`“${props.picture.title}” surati o'chirilsinmi?`)) {
    run(() => props.remove(props.picture.id))
  }
}

onBeforeUnmount(clearPreview)
</script>

<template>
  <form class="form" @submit.prevent="submit">
    <h3>{{ picture ? 'Suratni tahrirlash' : "Yangi surat qo'shish" }}</h3>
    <p v-if="full" class="error">
      Barcha joylar band. Yangi surat qo'shish uchun avval bittasini o'chiring.
    </p>

    <template v-else>
      <figure v-if="shownImage" class="preview">
        <div class="frame" :style="frameStyle"><img :src="shownImage" alt="Tanlangan surat" /></div>
        <figcaption>
          <strong>{{ draft.title }}</strong>
          <em v-if="draft.quote">“{{ draft.quote }}”</em>
        </figcaption>
      </figure>

      <button type="button" class="wide" :disabled="busy" @click="picker.click()">
        {{ shownImage ? 'Rasmni almashtirish' : 'Galereyadan rasm tanlash' }}
      </button>
      <p class="help">JPG, PNG yoki WEBP</p>
      <input ref="picker" type="file" :accept="ACCEPT" hidden @change="choose" />

      <label>
        Sarlavha
        <input v-model="draft.title" :maxlength="LIMITS.title" />
      </label>
      <label>
        Sana yoki payt
        <input v-model="draft.date" :maxlength="LIMITS.date" />
      </label>
      <label>
        Iqtibos yoki tavsif ({{ draft.quote.length }}/{{ LIMITS.quote }})
        <textarea v-model="draft.quote" rows="3" :maxlength="LIMITS.quote"></textarea>
      </label>

      <fieldset>
        <legend>Ramka uslubi</legend>
        <label v-for="(style, key) in FRAME_STYLES" :key="key" class="chip">
          <input v-model="draft.frame" type="radio" name="frame" :value="key" />
          <i :style="{ background: style.color }"></i>{{ style.label }}
        </label>
      </fieldset>

      <label>
        Devor
        <select v-model="wall" @change="chooseWall">
          <option v-for="name in WALLS" :key="name" :value="name">{{ name }}</option>
        </select>
      </label>
      <label>
        Devordagi joyi
        <select v-model.number="draft.slot">
          <option v-if="draft.slot < 0" :value="-1" disabled>Bu devorda bo'sh joy yo'q</option>
          <option v-for="p in places(wall)" :key="p.slot" :value="p.slot" :disabled="p.disabled">
            {{ p.label }}
          </option>
        </select>
      </label>
    </template>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="busy" class="help" role="status">Kuting…</p>

    <div class="actions">
      <button
        v-if="!full"
        type="submit"
        class="primary"
        :disabled="busy || draft.slot < 0 || (!picture && !files)"
      >
        {{ picture ? 'Saqlash' : "Muzeyga qo'shish" }}
      </button>
      <button type="button" @click="emit('done')">Bekor qilish</button>
      <button v-if="picture" type="button" class="danger" :disabled="busy" @click="destroy">
        O'chirish
      </button>
    </div>
  </form>
</template>

<style scoped>
h3 {
  margin: 0 0 14px;
  font-weight: 400;
  font-size: 20px;
}
.preview {
  margin: 0 0 14px;
  text-align: center;
}
.frame {
  display: inline-block;
  max-width: 100%;
  padding: 10px;
  border-style: solid;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
}
.frame img {
  display: block;
  max-width: 100%;
  max-height: 40vh;
}
figcaption strong,
figcaption em {
  display: block;
  margin-top: 8px;
  font-weight: 400;
  overflow-wrap: anywhere;
}
.wide {
  width: 100%;
  min-height: 48px;
}
fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0 0;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 8px;
  font-size: 13px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 9px 12px;
  border: 1px solid rgba(232, 200, 140, 0.25);
  border-radius: 999px;
}
.chip:has(input:checked) {
  border-color: #d8b46a;
  background: rgba(216, 180, 106, 0.18);
}
.chip i {
  width: 14px;
  height: 14px;
  border-radius: 50%;
}
.help {
  margin: 6px 0;
  font-size: 12px;
  opacity: 0.7;
  text-align: center;
}
.error {
  color: #ffb4a2;
  font-size: 14px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 18px;
}
</style>
