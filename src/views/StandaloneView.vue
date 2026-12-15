<script setup>
import { onMounted, shallowRef } from 'vue'
import MuseumApp from '../components/MuseumApp.vue'
import StatusScreen from '../components/StatusScreen.vue'
import { STANDALONE_MUSEUM } from '../data/settings.js'
import { loadMuseum } from '../utils/localStore.js'

// Without a server every visitor has a museum of their own, kept in their browser.
const loaded = shallowRef(null) // { museum, records }
onMounted(async () => (loaded.value = await loadMuseum(STANDALONE_MUSEUM)))
</script>

<template>
  <MuseumApp v-if="loaded" :museum="loaded.museum" :records="loaded.records" can-edit standalone />
  <StatusScreen v-else kind="loading" />
</template>
