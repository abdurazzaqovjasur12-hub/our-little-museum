<script setup>
import { ref, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import MuseumHub from '../components/MuseumHub.vue'
import RecoveryCodeDialog from '../components/RecoveryCodeDialog.vue'
import RecoverDialog from '../components/RecoverDialog.vue'
import MusicPlayer from '../components/MusicPlayer.vue'
import { useMine } from '../composables/useMine.js'
import { useMusic, releaseMusic } from '../composables/useMusic.js'
import { useEntryMusic } from '../composables/useEntryMusic.js'
import { slugFor } from '../utils/codes.js'
import { museumLink } from '../utils/links.js'
import * as api from '../utils/api.js'

const router = useRouter()
const route = useRoute()
const mine = useMine()
const busy = ref(false)
const createError = ref('')
const recoverError = ref('')
const notice = ref('')
// A recovery code on its way to the person: nothing else happens until it is saved.
const showCode = ref(null) // { code, museum: { code, name } }
// "Muallifmisiz?" links from a museum open this with its code filled in.
const recovering = ref(typeof route.query.tiklash === 'string')
const recoverStart = typeof route.query.tiklash === 'string' ? route.query.tiklash : ''

// The site's own song; a museum then plays the one its owner chose.
const music = useMusic('hub')
useEntryMusic(music)
onBeforeUnmount(releaseMusic)

const keepStorage = () => navigator.storage?.persist?.().catch(() => {})

async function create(form) {
  busy.value = true
  createError.value = ''
  try {
    const { museum, ownerKey, recoveryCode } = await api.createMuseum(form)
    // The keys are shown to nobody: the edit key stays in this browser, the recovery code is shown once.
    mine.add({ code: museum.code, name: museum.name, key: ownerKey })
    keepStorage()
    showCode.value = { code: recoveryCode, museum }
  } catch (error) {
    createError.value = error.message
  } finally {
    busy.value = false
  }
}

async function recover({ code, recoveryCode }) {
  busy.value = true
  recoverError.value = ''
  try {
    const { ownerKey, recoveryCode: fresh } = await api.recoverAccess(code, recoveryCode)
    const { museum } = await api.getMuseum(code, ownerKey)
    mine.add({ code, name: museum.name, key: ownerKey })
    keepStorage()
    recovering.value = false
    showCode.value = { code: fresh, museum }
  } catch (error) {
    recoverError.value = error.message
  } finally {
    busy.value = false
  }
}

const enter = () => {
  const { museum } = showCode.value
  showCode.value = null
  router.push(`/${slugFor(museum.code)}`)
}

async function remove(code) {
  const entry = mine.list.value.find((item) => item.code === code)
  notice.value = ''
  try {
    await api.deleteMuseum(code, entry?.key)
  } catch (error) {
    // Already gone from the server: only the entry in the list is left to clear.
    if (error.status !== 404 && error.status !== 410) {
      notice.value = error.message
      return
    }
  }
  mine.remove(code)
}
</script>

<template>
  <MuseumHub
    :museums="mine.list.value"
    :error="notice || mine.error.value"
    :busy="busy"
    :create-error="createError"
    @open="router.push(`/${slugFor($event)}`)"
    @create="create"
    @remove="remove"
    @recover="recovering = true"
  />
  <MusicPlayer :music="music.state" @play="music.play()" @pause="music.pause()" @volume="music.setVolume($event)" />
  <RecoverDialog
    v-if="recovering"
    :initial="recoverStart"
    :busy="busy"
    :error="recoverError"
    @recover="recover"
    @close="recovering = false"
  />
  <RecoveryCodeDialog
    v-if="showCode"
    :code="showCode.code"
    :museum-name="showCode.museum.name"
    :link="museumLink(showCode.museum.code)"
    @done="enter"
  />
</template>
