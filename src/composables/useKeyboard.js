import { onMounted, onBeforeUnmount } from 'vue'

const KEYS = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0]
}

/** WASD / arrows. Uses physical key codes, so any keyboard layout works. */
export function useKeyboard(onChange, enabled) {
  const held = new Set()

  function emit() {
    let x = 0
    let y = 0
    for (const code of held) {
      x += KEYS[code][0]
      y += KEYS[code][1]
    }
    onChange({ x: Math.sign(x), y: Math.sign(y) })
  }
  function down(event) {
    if (!KEYS[event.code] || event.ctrlKey || event.metaKey || event.altKey) return
    // Leave typing and the volume slider alone.
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement) return
    if (!enabled()) return // arrows then scroll the open panel
    event.preventDefault()
    held.add(event.code)
    emit()
  }
  function up(event) {
    if (held.delete(event.code)) emit()
  }
  function clear() {
    held.clear()
    emit()
  }

  onMounted(() => {
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    window.removeEventListener('blur', clear)
  })
}
