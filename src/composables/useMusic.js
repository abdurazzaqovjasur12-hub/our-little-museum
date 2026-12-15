// One music player for the whole app. It lives outside the components, so
// re-rendering, opening panels or remounting never restarts the song.
import { reactive } from 'vue'
import * as api from '../utils/api.js'

const DEFAULT_TRACK = {
  url: `${import.meta.env.BASE_URL}music/asta-sekin.m4a`,
  title: 'Asta-sekin',
  artist: 'Sevara Nazarxon va Shohruh'
}
const TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave']
const MAX_FILE = 25 * 1024 * 1024 // the server's limit too
export const ACCEPT = '.mp3,.wav,audio/mpeg,audio/wav'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// The volume is each visitor's own, remembered per museum on this device.
function createPlayer(code, { music, key, store = api }) {
  const volumeKey = `olm-volume:${code}`
  const loadVolume = () => {
    try {
      const value = Number(localStorage.getItem(volumeKey))
      return localStorage.getItem(volumeKey) === null || Number.isNaN(value) ? 0.6 : Math.min(1, Math.max(0, value))
    } catch {
      return 0.6
    }
  }
  const saveVolume = (value) => {
    try {
      localStorage.setItem(volumeKey, String(value))
    } catch {
      // Private browsing: the volume is simply not remembered.
    }
  }
  const state = reactive({
    playing: false,
    blocked: false, // the browser refused to start: offer a button
    missing: false, // the track file cannot be loaded
    volume: loadVolume(),
    busy: false, // a song is being sent to the server
    title: DEFAULT_TRACK.title,
    artist: DEFAULT_TRACK.artist,
    custom: false,
    error: ''
  })
  const audio = new Audio()
  audio.crossOrigin = 'anonymous' // the song may come from Supabase Storage; Web Audio stays silent without CORS
  audio.loop = true
  audio.preload = 'metadata' // the song is fetched when it starts, not on every visit (mobile data)
  let context = null
  let gain = null
  let objectUrl = null
  let wanted = false // the visitor wants music, even if the phone interrupted it
  let ready = null
  let attempts = 0

  function markMissing() {
    state.playing = false
    state.blocked = false
    state.missing = true
    if (store !== api && !state.custom) {
      // The serverless site may come without a song: that is an invitation, not an error.
      Object.assign(state, { title: 'Musiqa tanlanmagan', artist: "O'zingiz yoqtirgan qo'shiqni qo'shing", error: '' })
      return
    }
    state.error = state.custom
      ? "Tanlangan faylni ijro etib bo'lmadi. Boshqa fayl tanlang."
      : 'asta-sekin.m4a topilmadi. Uni public/music/ papkasiga qo\'ying yoki qurilmadan fayl tanlang.'
  }

  audio.addEventListener('playing', () => {
    Object.assign(state, { playing: true, blocked: false, missing: false, error: '' })
  })
  audio.addEventListener('pause', () => (state.playing = false))
  audio.addEventListener('error', markMissing)

  // Volume goes through Web Audio because iOS ignores audio.volume.
  function connect() {
    if (context) return
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return
    // Lets iPhones play even with the silent switch on.
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
    context = new AudioContext()
    gain = context.createGain()
    gain.gain.value = state.volume
    context.createMediaElementSource(audio).connect(gain).connect(context.destination)
    context.onstatechange = () => {
      if (context.state !== 'running' && !audio.paused) audio.pause()
    }
  }

  /** Starts or resumes; never rewinds. Resolves to false if nothing plays. */
  async function play() {
    wanted = true
    const attempt = ++attempts
    try {
      connect()
      if (!context) audio.volume = state.volume
      if (audio.error) audio.load() // try again, the file may be there now
      // Both calls must happen before the first await to count as a user gesture.
      const resumed = context && context.state !== 'running' ? context.resume() : null
      const started = audio.play()
      started.catch(() => {}) // handled by the await below
      // A refusal shows at once as a rejected play(). Otherwise be patient: while the 3D hall loads,
      // a slow phone may need a few seconds to start its sound.
      if (resumed) await Promise.race([resumed, wait(4000), started.then(() => new Promise(() => {}))])
      if (context && context.state !== 'running') {
        if (attempt !== attempts) return false // a newer tap is already starting it
        audio.pause()
        state.blocked = true
        return false
      }
      await started
      return true
    } catch (error) {
      if (error?.name === 'NotAllowedError') state.blocked = true
      else if (error?.name === 'NotSupportedError') markMissing()
      return false
    }
  }

  function pause() {
    wanted = false
    state.blocked = false
    audio.pause()
  }

  function setVolume(value) {
    state.volume = value
    if (gain) gain.gain.value = value
    else audio.volume = value
    saveVolume(value)
  }

  function useTrack(url, custom, name, local = false) {
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    objectUrl = local ? url : null
    audio.src = url
    Object.assign(state, {
      custom,
      title: custom ? name.replace(/\.(mp3|wav)$/i, '') : DEFAULT_TRACK.title,
      artist: custom ? 'Muzey egasi tanlagan musiqa' : DEFAULT_TRACK.artist,
      missing: false,
      error: ''
    })
  }

  // Every visitor hears the song the museum's owner chose, or the default one.
  async function load() {
    if (music?.url) useTrack(music.url, true, music.name)
    else useTrack(DEFAULT_TRACK.url, false)
  }
  const init = () => (ready ??= load())

  function canPlay(url) {
    return new Promise((resolve) => {
      const probe = new Audio()
      probe.crossOrigin = 'anonymous'
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => resolve(true)
      probe.onerror = () => resolve(false)
      setTimeout(() => resolve(true), 4000)
      probe.src = url
    })
  }

  async function replace(file) {
    if (!TYPES.includes(file.type) && !/\.(mp3|wav)$/i.test(file.name)) {
      state.error = 'Faqat MP3 yoki WAV fayl tanlang.'
      return
    }
    if (file.size > MAX_FILE) {
      state.error = 'Fayl juda katta (25 MB dan oshmasin).'
      return
    }
    if (state.busy) return
    const url = URL.createObjectURL(file)
    const playable = await canPlay(url)
    URL.revokeObjectURL(url)
    if (!playable) {
      state.error = "Bu faylni musiqa sifatida ijro etib bo'lmaydi."
      return
    }
    // The song goes to the server first, so that every visitor hears it.
    state.busy = true
    state.error = ''
    try {
      const saved = await store.uploadMusic(code, key, file)
      useTrack(saved.url, true, saved.name)
    } catch (error) {
      state.error = error.message
      return
    } finally {
      state.busy = false
    }
    await play()
  }

  async function restoreDefault() {
    state.error = ''
    try {
      await store.deleteMusic(code, key)
    } catch (error) {
      state.error = error.message
      return
    }
    useTrack(DEFAULT_TRACK.url, false)
    await play()
  }

  // Phones may stop sound in the background; carry on when the visitor returns.
  const onVisibility = () => {
    if (!document.hidden && wanted && audio.paused && !state.missing) play()
  }
  document.addEventListener('visibilitychange', onVisibility)

  function destroy() {
    document.removeEventListener('visibilitychange', onVisibility)
    audio.pause()
    if (objectUrl) URL.revokeObjectURL(objectUrl)
    context?.close()
  }

  return { state, init, play, pause, setVolume, replace, restoreDefault, destroy }
}

// One player at a time: the one of the museum that is open. Each museum has its own
// volume and its own chosen song.
let player = null
let playerFor = null
/** `options`: { music: { url, name } | null, key: the owner's key, or '' for visitors, store }. */
export function useMusic(code, options = {}) {
  if (player && playerFor !== code) releaseMusic()
  if (!player) {
    player = createPlayer(code, options)
    playerFor = code
  }
  return player
}

/** Stops the music and frees the player, e.g. when leaving a museum. */
export function releaseMusic() {
  player?.destroy()
  player = null
  playerFor = null
}

// During development, replace the player cleanly when this file is edited.
import.meta.hot?.dispose(releaseMusic)
