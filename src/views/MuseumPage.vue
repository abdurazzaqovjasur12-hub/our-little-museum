<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MuseumApp from '../components/MuseumApp.vue'
import StatusScreen from '../components/StatusScreen.vue'
import { parseSlug, slugFor } from '../utils/codes.js'
import { keyFor, rememberMuseum } from '../utils/mine.js'
import * as api from '../utils/api.js'

// One address = one museum. The code in the address decides which museum the server sends,
// so everybody who opens the same link sees the same museum.
const props = defineProps({ slug: { type: String, required: true } })
const route = useRoute()
const router = useRouter()
const code = parseSlug(props.slug)

const state = ref(code ? 'loading' : 'missing')
const message = ref('')
const loaded = ref(null) // { museum, records, key }

/** An edit link (…#kalit=KEY) gives this browser the right to edit; the key is then removed from the address. */
async function claimEditLink() {
  const key = /^#kalit=([A-Za-z0-9_-]{16,128})$/.exec(route.hash)?.[1]
  if (!key) return
  try {
    if (await api.isOwnerKey(code, key)) rememberMuseum({ code, name: '', key })
  } finally {
    router.replace({ path: route.path })
  }
}

async function load() {
  if (!code) return
  state.value = 'loading'
  try {
    // A museum written with capitals or odd spacing is shown under its proper address.
    if (props.slug !== slugFor(code)) {
      await router.replace({ path: `/${slugFor(code)}`, hash: route.hash }) // the page is rebuilt and loads again
      return
    }
    await claimEditLink().catch(() => {})
    const key = keyFor(code)
    const { museum, records } = await api.getMuseum(code, key)
    const owner = museum.owner === true
    if (owner) rememberMuseum({ code, name: museum.name, key })
    loaded.value = { museum, records, key: owner ? key : '' }
    state.value = 'ready'
  } catch (error) {
    state.value = error.status === 404 ? 'missing' : error.status === 410 ? 'gone' : 'error'
    message.value = error.message
  }
}

const canEdit = computed(() => Boolean(loaded.value?.key))
onMounted(load)
</script>

<template>
  <MuseumApp
    v-if="state === 'ready'"
    :museum="loaded.museum"
    :records="loaded.records"
    :owner-key="loaded.key"
    :can-edit="canEdit"
    @exit="router.push('/')"
    @refresh="load"
  />
  <StatusScreen v-else :kind="state" :message="message" @retry="load" />
</template>
