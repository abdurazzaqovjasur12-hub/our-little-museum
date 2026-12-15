<script setup>
import MuseumApp from '../components/MuseumApp.vue'
import { STANDALONE_MUSEUM } from '../data/settings.js'

// The one museum of a serverless site: `samples` makes it show the pictures of content.json.
const museum = { ...STANDALONE_MUSEUM, code: 'standalone', samples: true, welcome: {}, music: null }
</script>

<template>
  <MuseumApp :museum="museum" :records="[]" standalone />
</template>
