<script setup>
defineProps({
  welcome: { type: Object, required: true },
  title: { type: String, default: 'SEN UCHUN MUZEY' },
  author: { type: String, default: '' },
  ready: { type: Boolean, default: false },
  standalone: { type: Boolean, default: false } // the only museum: there is no list to go back to
})
defineEmits(['enter', 'exit'])

// Fixed pseudo-random positions for the floating specks of light.
const motes = Array.from({ length: 18 }, (_, i) => ({
  left: `${(i * 53 + 7) % 100}%`,
  top: `${(i * 37 + 23) % 100}%`,
  animationDelay: `${-(i * 1.7)}s`,
  animationDuration: `${11 + (i % 5) * 2}s`
}))
</script>

<template>
  <section class="welcome">
    <div class="light" aria-hidden="true"></div>
    <span v-for="(style, i) in motes" :key="i" class="mote" :style="style" aria-hidden="true"></span>

    <button v-if="!standalone" class="back" @click="$emit('exit')">‹ Muzeylar</button>

    <div class="content">
      <p class="eyebrow rise" style="--d: 0.2s">Xush kelibsiz</p>
      <h1 class="rise" style="--d: 0.5s">{{ title }}</h1>
      <p v-if="author" class="author rise" style="--d: 0.7s">Muallif: {{ author }}</p>
      <p class="message rise" style="--d: 0.9s">{{ welcome.message }}</p>
      <div class="divider rise" style="--d: 1.2s" aria-hidden="true"><i></i></div>
      <blockquote class="rise" style="--d: 1.5s">“{{ welcome.quote }}”</blockquote>
      <p class="subquote rise" style="--d: 2.1s">{{ welcome.subquote }}</p>
      <button class="rise" style="--d: 2.6s" :disabled="!ready" @click="$emit('enter')">
        Muzeyga kirish
      </button>
    </div>
  </section>
</template>

<style scoped>
.welcome {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  overflow-x: hidden;
  overflow-y: auto;
  padding: calc(28px + env(safe-area-inset-top)) 26px calc(28px + env(safe-area-inset-bottom));
  background: radial-gradient(ellipse at 50% 35%, rgba(70, 46, 30, 0.84), rgba(16, 11, 9, 0.97) 75%);
}
.light {
  position: fixed;
  top: -30vmax;
  left: 50%;
  width: 90vmax;
  height: 90vmax;
  margin-left: -45vmax;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 207, 135, 0.26), transparent 62%);
  animation: breathe 9s ease-in-out infinite;
  pointer-events: none;
}
.mote {
  position: fixed;
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: #ffe2ad;
  box-shadow: 0 0 10px 2px rgba(255, 214, 150, 0.7);
  opacity: 0;
  animation: float linear infinite;
  pointer-events: none;
}
.content {
  position: relative;
  margin: auto; /* centres, yet stays scrollable on short screens */
  max-width: 560px;
  text-align: center;
}
.eyebrow {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.42em;
  text-transform: uppercase;
  color: #d8b46a;
}
h1 {
  margin: 10px 0 0;
  overflow-wrap: anywhere;
  font-size: clamp(34px, 9.5vw, 58px);
  font-weight: 400;
  line-height: 1.12;
  text-shadow: 0 0 40px rgba(255, 205, 130, 0.35);
}
.author {
  margin: 8px 0 0;
  font-size: 13px;
  letter-spacing: 0.08em;
  color: #e8cf9c;
  overflow-wrap: anywhere;
}
.message {
  margin: 14px 0 0;
  font-size: 14px;
  line-height: 1.6;
  opacity: 0.75;
}
.divider {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin: 24px 0;
}
.divider::before,
.divider::after {
  content: '';
  width: 56px;
  height: 1px;
  background: linear-gradient(90deg, transparent, #d8b46a);
}
.divider::after {
  transform: scaleX(-1);
}
.divider i {
  width: 6px;
  height: 6px;
  background: #d8b46a;
  transform: rotate(45deg);
}
blockquote {
  margin: 0;
  font-size: clamp(19px, 5.2vw, 25px);
  font-style: italic;
  line-height: 1.55;
  overflow-wrap: anywhere;
}
.subquote {
  margin: 18px 0 0;
  font-size: 14px;
  color: #e8cf9c;
}
button {
  margin-top: 32px;
  min-height: 54px;
  padding: 0 40px;
  border-radius: 999px;
  font-size: 16px;
  letter-spacing: 0.06em;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
  box-shadow: 0 10px 34px rgba(216, 180, 106, 0.32);
}
button.back {
  position: fixed;
  top: calc(14px + env(safe-area-inset-top));
  left: calc(14px + env(safe-area-inset-left));
  z-index: 1;
  min-height: 38px;
  margin: 0;
  padding: 0 14px;
  font-size: 13px;
  letter-spacing: 0;
  color: #f6eee2;
  background: rgba(27, 21, 18, 0.6);
  border: 1px solid rgba(232, 200, 140, 0.4);
  box-shadow: none;
}
button:disabled {
  cursor: wait;
  filter: saturate(0.4);
}
.rise {
  animation: rise 1.4s cubic-bezier(0.2, 0.7, 0.2, 1) var(--d) both;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
@keyframes breathe {
  50% {
    opacity: 0.6;
    transform: scale(1.08);
  }
}
@keyframes float {
  15%,
  80% {
    opacity: 0.7;
  }
  to {
    transform: translate(18px, -130px);
  }
}

/* Cinematic exit: the words drift towards the viewer and the room opens up. */
.cinema-leave-active {
  transition: opacity 2s ease 0.3s;
  pointer-events: none;
}
.cinema-leave-active .content {
  transition: opacity 0.9s ease, transform 2s ease;
}
.cinema-leave-to {
  opacity: 0;
}
.cinema-leave-to .content {
  opacity: 0;
  transform: scale(1.12);
}

@media (prefers-reduced-motion: reduce) {
  .rise,
  .light,
  .mote {
    animation: none;
  }
  .cinema-leave-active,
  .cinema-leave-active .content {
    transition: none;
  }
}
</style>
