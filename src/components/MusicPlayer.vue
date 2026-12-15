<script setup>
import { ref } from 'vue'
import { ACCEPT } from '../composables/useMusic.js'

defineProps({
  music: { type: Object, required: true },
  editable: { type: Boolean, default: false } // only the museum's owner may change the song
})
const emit = defineEmits(['play', 'pause', 'volume', 'replace', 'restore'])

const open = ref(false)
const picker = ref(null)

function pick(event) {
  const file = event.target.files?.[0]
  if (file) emit('replace', file)
  event.target.value = ''
}
</script>

<template>
  <!-- Clear invitation when the browser would not start the music by itself. -->
  <button v-if="music.blocked && !music.playing" class="start-music" @click="emit('play')">
    ♪ Musiqani boshlash
  </button>

  <div class="player">
    <button class="round" :aria-expanded="open" aria-label="Musiqa" @click="open = !open">
      <span v-if="open">✕</span>
      <span v-else-if="music.playing" class="bars" aria-hidden="true"><i></i><i></i><i></i></span>
      <span v-else>♫</span>
    </button>

    <div v-show="open" class="panel">
      <div class="now">
        <button
          class="toggle"
          :aria-label="music.playing ? 'Pauza' : 'Ijro'"
          @click="emit(music.playing ? 'pause' : 'play')"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="music.playing" d="M7 5h3.5v14H7zM13.500 5H17v14h-3.500z" />
            <path v-else d="M8 5l11 7-11 7z" />
          </svg>
        </button>
        <div class="track">
          <strong>{{ music.title }}</strong>
          <small>{{ music.artist }}</small>
        </div>
      </div>

      <label class="volume">
        <span>Ovoz</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="music.volume"
          @input="emit('volume', Number($event.target.value))"
          @pointerup="$event.target.blur()"
        />
        <output>{{ Math.round(music.volume * 100) }}%</output>
      </label>

      <div class="row">
        <template v-if="editable">
          <button class="pill" :disabled="music.busy" @click="picker.click()">
            {{ music.busy ? 'Yuklanmoqda…' : 'Boshqa musiqa (MP3, WAV)' }}
          </button>
          <button v-if="music.custom" class="pill" :disabled="music.busy" @click="emit('restore')">Asl musiqa</button>
        </template>
      </div>
      <p v-if="music.error" class="error" role="alert">{{ music.error }}</p>
      <input ref="picker" type="file" :accept="ACCEPT" hidden @change="pick" />
    </div>
  </div>
</template>

<style scoped>
.start-music {
  position: absolute;
  top: calc(96px + env(safe-area-inset-top));
  left: 50%;
  transform: translateX(-50%);
  min-height: 48px;
  padding: 0 24px;
  white-space: nowrap;
  border-radius: 999px;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
  animation: glow 2.4s ease-in-out infinite;
}
.player {
  position: absolute;
  top: calc(12px + env(safe-area-inset-top));
  right: calc(12px + env(safe-area-inset-right));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
}
.round {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  padding: 0;
  border-radius: 50%;
  font-size: 20px;
}
.bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 17px;
}
.bars i {
  width: 3px;
  height: 100%;
  background: #e8cf9c;
  transform-origin: bottom;
  animation: bounce 1s ease-in-out infinite alternate;
}
.bars i:nth-child(2) {
  animation-delay: -0.6s;
}
.bars i:nth-child(3) {
  animation-delay: -0.3s;
}
.panel {
  width: min(292px, calc(100vw - 24px));
  padding: 14px;
  border-radius: 18px;
  background: rgba(27, 21, 18, 0.93);
  border: 1px solid rgba(232, 200, 140, 0.3);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.4);
}
.now {
  display: flex;
  align-items: center;
  gap: 12px;
}
.toggle {
  flex: none;
  display: grid;
  place-items: center;
  width: 50px;
  height: 50px;
  padding: 0;
  border-radius: 50%;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
}
.toggle svg {
  width: 22px;
  fill: #241a12;
}
.track {
  min-width: 0;
}
.track strong,
.track small {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.track strong {
  font-size: 17px;
  font-weight: 400;
}
.track small {
  color: #d8b46a;
  font-size: 12px;
}
.volume {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  font-size: 12px;
}
.volume input {
  flex: 1;
  min-width: 0;
  height: 32px;
  accent-color: #d8b46a;
}
.volume output {
  width: 36px;
  text-align: right;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.pill {
  flex: 1 1 auto;
  min-height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 13px;
  background: transparent;
}
.error {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.4;
  color: #ffb4a2;
}
@keyframes bounce {
  from {
    transform: scaleY(0.25);
  }
}
@keyframes glow {
  50% {
    box-shadow: 0 0 26px rgba(232, 200, 140, 0.6);
  }
}
@media (prefers-reduced-motion: reduce) {
  .bars i,
  .start-music {
    animation: none;
  }
}
</style>
