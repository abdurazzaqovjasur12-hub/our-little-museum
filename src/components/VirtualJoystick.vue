<script setup>
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { stickVector } from '../utils/stick.js'

// A floating stick: it appears under whichever spot of the zone the thumb
// touches, so it is comfortable with one hand or two.
const emit = defineEmits(['move'])
const zone = ref(null)
const base = ref(null)
const knob = reactive({ x: 0, y: 0 })
const origin = ref(null) // null = resting in the corner
let activeId = null
let centre = { x: 0, y: 0 }
let radius = 50

function update(event) {
  const stick = stickVector(event.clientX - centre.x, event.clientY - centre.y, radius)
  // Past the rim the base trails the thumb, so reversing stays quick.
  centre.x += stick.overX
  centre.y += stick.overY
  const rect = zone.value.getBoundingClientRect()
  origin.value = { x: centre.x - rect.left, y: centre.y - rect.top }
  knob.x = stick.knobX
  knob.y = stick.knobY
  emit('move', { x: stick.x, y: stick.y })
}
function start(event) {
  if (activeId !== null) return
  activeId = event.pointerId
  zone.value.setPointerCapture(activeId)
  const half = base.value.offsetWidth / 2
  const rect = zone.value.getBoundingClientRect()
  radius = half * 0.75
  // Keep the whole stick on screen.
  centre = {
    x: Math.max(rect.left + half + 6, event.clientX),
    y: Math.min(rect.bottom - half - 6, event.clientY)
  }
  update(event)
}
function move(event) {
  if (event.pointerId === activeId) update(event)
}
function reset() {
  activeId = null
  origin.value = null
  knob.x = knob.y = 0
  emit('move', { x: 0, y: 0 })
}
function end(event) {
  if (event.pointerId === activeId) reset()
}

onMounted(() => {
  window.addEventListener('blur', reset)
  window.addEventListener('resize', reset)
})
onBeforeUnmount(() => {
  window.removeEventListener('blur', reset)
  window.removeEventListener('resize', reset)
  emit('move', { x: 0, y: 0 })
})
</script>

<template>
  <div
    ref="zone"
    class="zone"
    aria-label="Harakat joystigi"
    @pointerdown.prevent="start"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
    @contextmenu.prevent
  >
    <div
      ref="base"
      class="joystick"
      :class="{ active: origin }"
      :style="origin ? { left: `${origin.x}px`, top: `${origin.y}px` } : null"
    >
      <div class="knob" :style="{ transform: `translate(${knob.x}px, ${knob.y}px)` }"></div>
    </div>
  </div>
</template>

<style scoped>
.zone {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 55%;
  height: 46%;
  touch-action: none;
}
.joystick {
  position: absolute;
  left: calc(22px + env(safe-area-inset-left));
  bottom: calc(26px + env(safe-area-inset-bottom));
  width: clamp(116px, 32vmin, 148px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 1px solid rgba(232, 200, 140, 0.45);
  background: rgba(27, 21, 18, 0.34);
  opacity: 0.8;
  pointer-events: none;
}
.joystick.active {
  bottom: auto;
  transform: translate(-50%, -50%);
  opacity: 1;
}
.knob {
  width: 44%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fff3da, #c9a45c);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
}
@media (hover: hover) and (pointer: fine) {
  .zone {
    display: none;
  }
}
/* Touch laptops, and Android phones that report a stylus as a mouse. */
@media (any-pointer: coarse) {
  .zone {
    display: block;
  }
}
</style>
