<script setup>
import { computed } from 'vue'

const props = defineProps({
  kind: { type: String, required: true }, // loading | missing | gone | error
  message: { type: String, default: '' }
})
defineEmits(['retry'])

const text = computed(
  () =>
    ({
      loading: { title: 'Muzey yuklanmoqda…', body: '' },
      missing: { title: 'Muzey topilmadi', body: "Havolani tekshiring: u noto'g'ri yozilgan yoki bunday muzey yo'q." },
      gone: { title: "Muzey o'chirilgan", body: "Egasi bu muzeyni o'chirib tashlagan." },
      error: { title: "Muzeyni ochib bo'lmadi", body: props.message }
    })[props.kind]
)
</script>

<template>
  <section class="status" :aria-busy="kind === 'loading'">
    <div class="box">
      <span v-if="kind === 'loading'" class="spinner" aria-hidden="true"></span>
      <h1>{{ text.title }}</h1>
      <p v-if="text.body">{{ text.body }}</p>
      <div v-if="kind !== 'loading'" class="actions">
        <button v-if="kind === 'error'" class="primary" @click="$emit('retry')">Qayta urinish</button>
        <RouterLink to="/" custom v-slot="{ navigate }">
          <button :class="kind === 'error' ? '' : 'primary'" @click="navigate">Bosh sahifaga</button>
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.status {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  background: radial-gradient(ellipse at 50% 30%, rgba(70, 46, 30, 0.9), rgba(16, 11, 9, 1) 75%);
}
.box {
  max-width: 420px;
  text-align: center;
}
h1 {
  margin: 0;
  font-size: clamp(24px, 6vw, 32px);
  font-weight: 400;
}
p {
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 1.6;
  opacity: 0.75;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  margin-top: 24px;
}
button {
  min-height: 48px;
  padding: 0 26px;
  border-radius: 999px;
  font-size: 15px;
}
.primary {
  border: 0;
  font-weight: 600;
  background: linear-gradient(135deg, #f1d9a2, #c59a52);
  color: #241a12;
}
.spinner {
  display: block;
  width: 34px;
  height: 34px;
  margin: 0 auto 18px;
  border-radius: 50%;
  border: 3px solid rgba(232, 200, 140, 0.25);
  border-top-color: #d8b46a;
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .spinner {
    animation-duration: 3s;
  }
}
</style>
