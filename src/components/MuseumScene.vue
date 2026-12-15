<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { createMuseum } from '../three/createMuseum.js'
import { useCameraGestures } from '../composables/useCameraGestures.js'

const props = defineProps({
  pictures: { type: Array, required: true },
  getInput: { type: Function, required: true },
  paused: { type: Boolean, default: false }
})
const emit = defineEmits(['near'])

const container = ref(null)
const failed = ref(false)
let museum = null

useCameraGestures(container, {
  look: (dx, dy) => museum?.look(dx, dy),
  zoom: (factor) => museum?.zoom(factor)
})

onMounted(() => {
  try {
    museum = createMuseum(container.value, {
      pictures: props.pictures,
      getInput: props.getInput,
      onNear: (index) => emit('near', index)
    })
    // Repaint once the bundled font has arrived.
    Promise.all([
      document.fonts.load('32px Lora'),
      document.fonts.load('italic 32px Lora')
    ]).then(() => museum?.setPictures(props.pictures, true))
  } catch (error) {
    console.error(error)
    failed.value = true
  }
})
watch(() => props.paused, (value) => museum?.setPaused(value))
watch(() => props.pictures, (pictures) => museum?.setPictures(pictures))
defineExpose({ enter: (duration) => museum?.enter(duration) })
onBeforeUnmount(() => {
  museum?.dispose()
  museum = null
})
</script>

<template>
  <div ref="container" class="scene">
    <p v-if="failed" class="scene-error">
      3D muzeyni ishga tushirib bo'lmadi. WebGL yoqilgan brauzerdan foydalaning.
    </p>
  </div>
</template>

<style scoped>
.scene {
  position: absolute;
  inset: 0;
  touch-action: none;
  cursor: grab;
}
.scene:active {
  cursor: grabbing;
}
.scene :deep(canvas) {
  display: block;
}
.scene-error {
  position: absolute;
  inset: 40% 24px auto;
  text-align: center;
}
</style>
