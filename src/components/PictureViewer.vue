<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { paintingUrl } from '../three/textures.js'

const props = defineProps({
  pictures: { type: Array, required: true },
  startId: { type: String, required: true },
  editable: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'edit'])

const index = ref(Math.max(0, props.pictures.findIndex((p) => p.id === props.startId)))
const picture = computed(() => props.pictures[index.value])
const image = computed(() => picture.value.src ?? paintingUrl(picture.value.art ?? 0))
const closeButton = ref(null)
let swipeFrom = null

function step(direction) {
  index.value = (index.value + direction + props.pictures.length) % props.pictures.length
}
function onKey(event) {
  if (event.key === 'Escape') emit('close')
  if (event.key === 'ArrowLeft') step(-1)
  if (event.key === 'ArrowRight') step(1)
}
function swipeEnd(event) {
  const distance = swipeFrom === null ? 0 : event.clientX - swipeFrom
  swipeFrom = null
  if (Math.abs(distance) > 50) step(distance > 0 ? -1 : 1)
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  closeButton.value.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="viewer" role="dialog" aria-modal="true" :aria-label="picture.title" @click.self="emit('close')">
    <button ref="closeButton" class="close" aria-label="Yopish" @click="emit('close')">✕</button>
    <figure>
      <img
        :src="image"
        :alt="picture.title"
        draggable="false"
        @pointerdown="swipeFrom = $event.clientX"
        @pointerup="swipeEnd"
        @pointercancel="swipeFrom = null"
      />
      <figcaption>
        <h2>{{ picture.title }}</h2>
        <small>{{ picture.date }}</small>
        <p v-if="picture.quote">“{{ picture.quote }}”</p>
      </figcaption>
    </figure>
    <nav>
      <button aria-label="Oldingi surat" @click="step(-1)">‹</button>
      <button v-if="editable" @click="emit('edit', picture.id)">✎ Tahrirlash</button>
      <button aria-label="Keyingi surat" @click="step(1)">›</button>
    </nav>
  </div>
</template>

<style scoped>
.viewer {
  position: absolute;
  inset: 0;
  z-index: 15;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: calc(64px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));
  background: rgba(12, 8, 7, 0.985);
}
.close {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top));
  right: calc(12px + env(safe-area-inset-right));
  width: 46px;
  height: 46px;
  border-radius: 50%;
}
figure {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0;
  width: 100%;
}
img {
  min-height: 0;
  max-width: 100%;
  object-fit: contain;
  border: 8px solid #f7f1e6;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.6);
  touch-action: pan-y pinch-zoom;
}
figcaption {
  max-width: 520px;
  max-height: 35%;
  flex: none;
  overflow-y: auto;
  text-align: center;
  overflow-wrap: anywhere;
}
h2 {
  margin: 14px 0 2px;
  font-weight: 400;
  font-size: 22px;
}
small {
  color: #d8b46a;
}
p {
  font-style: italic;
  line-height: 1.5;
}
nav {
  display: flex;
  gap: 12px;
}
nav button {
  min-width: 52px;
  min-height: 46px;
  padding: 0 16px;
  border-radius: 999px;
}
</style>
