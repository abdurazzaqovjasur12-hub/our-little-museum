<script setup>
defineProps({
  memory: { type: Object, default: null },
  editable: { type: Boolean, default: false }
})
defineEmits(['view', 'edit'])
</script>

<template>
  <Transition name="rise">
    <article v-if="memory" :key="memory.id" class="memory">
      <h2>{{ memory.title }}</h2>
      <small>{{ memory.date }}</small>
      <p v-if="memory.quote">“{{ memory.quote }}”</p>
      <div class="actions">
        <button @click="$emit('view', memory.id)">Ko'rish</button>
        <button v-if="editable" aria-label="Tahrirlash" @click="$emit('edit', memory.id)">✎</button>
      </div>
    </article>
  </Transition>
</template>

<style scoped>
.memory {
  position: absolute;
  right: calc(12px + env(safe-area-inset-right));
  bottom: calc(24px + env(safe-area-inset-bottom));
  width: min(300px, calc(100vw - 186px));
  max-height: 46%;
  overflow-y: auto;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(27, 21, 18, 0.84);
  border-left: 3px solid #d8b46a;
  overflow-wrap: anywhere;
}
h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 400;
}
small {
  color: #d8b46a;
}
p {
  margin: 8px 0 0;
  font-size: 13px;
  font-style: italic;
  line-height: 1.5;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
button {
  min-height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13px;
}
.rise-enter-active,
.rise-leave-active {
  transition: opacity 0.35s, transform 0.35s;
}
.rise-enter-from,
.rise-leave-to {
  opacity: 0;
  transform: translateY(12px);
}
</style>
