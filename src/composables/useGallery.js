import { ref, shallowRef, computed } from 'vue'
import content from '../data/content.json'
import { pickWelcome, cleanName } from '../utils/content.js'
import { mergeGallery, planSave, planDelete, recordsFromFile } from '../utils/gallery.js'
import { blobToDataUrl, dataUrlToBlob } from '../utils/image.js'
import * as api from '../utils/api.js'
import { rememberMuseum } from '../utils/mine.js'

/**
 * The pictures and texts of one museum, kept on the server.
 * `museum`: { code, name, samples, welcome, key }; `initial`: the pictures the server sent.
 * `store`: where changes are saved: the server, or this browser (utils/localStore.js).
 */
export function useGallery(museum, initial, store = api) {
  const { code, key } = museum
  // A new museum starts empty unless its owner asked for the sample pictures.
  const defaults = { welcome: content.welcome, pictures: museum.samples ? content.pictures : [] }
  const defaultIds = new Set(defaults.pictures.map((picture) => picture.id))

  const records = shallowRef(initial)
  const name = ref(museum.name)
  const author = ref(museum.author ?? '')
  const welcomeEdits = ref(pickWelcome(museum.welcome))
  const storageError = ref('')

  const welcome = computed(() => ({ ...defaults.welcome, ...welcomeEdits.value }))
  const pictures = computed(() =>
    mergeGallery(defaults.pictures, records.value).map((picture) => ({
      ...picture,
      src: picture.image,
      thumbSrc: picture.thumbUrl ?? picture.image
    }))
  )

  /** The screen changes only after the server has accepted the change. */
  async function commit(changes) {
    records.value = await store.writeRecords(code, key, changes)
  }

  const savePicture = async (draft) => {
    const id = draft.id ?? `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
    await commit(planSave(pictures.value, { ...draft, id }, defaultIds))
  }
  const deletePicture = (id) => commit(planDelete(id, defaultIds))

  async function rename(value) {
    const clean = cleanName(value)
    if (!clean) throw new Error('Muzeyga nom bering.')
    const { museum: saved } = await store.updateMuseum(code, key, { name: clean })
    name.value = saved.name
    if (store === api) rememberMuseum({ code, name: saved.name, key })
  }

  async function setAuthor(value) {
    const { museum: saved } = await store.updateMuseum(code, key, { author: cleanName(value) })
    author.value = saved.author
  }

  // Texts are typed letter by letter, so they are sent once typing pauses.
  let pending = null
  let timer = null
  async function sendWelcome(options) {
    clearTimeout(timer)
    if (!pending) return
    const welcomeToSend = pending
    pending = null
    try {
      await store.updateMuseum(code, key, { welcome: welcomeToSend }, options)
      storageError.value = ''
    } catch (error) {
      pending ??= welcomeToSend
      storageError.value = `Matn saqlanmadi: ${error.message}`
    }
  }
  function updateWelcome(field, value) {
    welcomeEdits.value = { ...welcomeEdits.value, [field]: value }
    pending = welcomeEdits.value
    clearTimeout(timer)
    timer = setTimeout(sendWelcome, 700)
  }
  /** Sends anything still waiting; safe to call while the page is closing. */
  const flush = () => sendWelcome({ keepalive: true })

  async function imageData(picture) {
    if (!picture.image) return picture.image
    if (!/^(https?:)?\/\/|^\/api\/|^blob:/.test(picture.image)) return picture.image // ./photos/…
    const response = await fetch(picture.image)
    if (!response.ok) throw new Error("Rasmni yuklab bo'lmadi.")
    return blobToDataUrl(await response.blob())
  }

  async function exportFile() {
    const list = await Promise.all(
      mergeGallery(defaults.pictures, records.value).map(async (p) => ({
        id: p.id, title: p.title, date: p.date, quote: p.quote,
        frame: p.frame, slot: p.slot, art: p.art, sample: p.sample,
        image: await imageData(p)
      }))
    )
    const blob = new Blob([JSON.stringify({ welcome: welcome.value, pictures: list })],
      { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'content.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  }

  async function importFile(file) {
    let data, put
    try {
      data = JSON.parse(await file.text())
      put = recordsFromFile(data, defaultIds, dataUrlToBlob)
    } catch {
      throw new Error("Bu muzey fayli emas. Hech narsa o'zgarmadi.")
    }
    await commit({ clear: true, put })
    welcomeEdits.value = pickWelcome(data.welcome)
    pending = welcomeEdits.value
    await sendWelcome()
    if (storageError.value) throw new Error(storageError.value)
  }

  async function reset() {
    await commit({ clear: true })
    welcomeEdits.value = {}
    pending = {}
    await sendWelcome()
    if (storageError.value) throw new Error(storageError.value)
  }

  return { name, author, setAuthor, welcome, pictures, storageError, savePicture, deletePicture, rename, updateWelcome,
    flush, exportFile, importFile, reset }
}
