import { onMounted, onBeforeUnmount } from 'vue'

const GESTURES = ['pointerup', 'click', 'keydown']

/**
 * Starts the song as soon as the page opens. Browsers refuse sound before the visitor's first touch,
 * so if they do, the first tap or key press anywhere on the page starts it.
 */
export function useEntryMusic(music) {
  const stop = () => GESTURES.forEach((name) => window.removeEventListener(name, start, true))
  let left = false

  async function start() {
    if (await music.play()) stop()
  }
  onMounted(async () => {
    GESTURES.forEach((name) => window.addEventListener(name, start, true))
    await music.init()
    if (left) return
    await start()
    music.state.blocked = false // expected here: the first tap will do, no need for a button
  })
  onBeforeUnmount(() => {
    left = true
    stop()
  })
}
