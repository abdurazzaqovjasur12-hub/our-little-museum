import { onMounted, onBeforeUnmount } from 'vue'

/** Drag (mouse or one finger) to look, wheel or pinch to zoom. */
export function useCameraGestures(element, { look, zoom }) {
  const pointers = new Map()
  const spread = () => {
    const [a, b] = [...pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  function down(event) {
    element.value.setPointerCapture(event.pointerId)
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }
  function move(event) {
    const last = pointers.get(event.pointerId)
    if (!last) return
    const before = pointers.size === 2 ? spread() : 0
    const dx = event.clientX - last.x
    const dy = event.clientY - last.y
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 1) look(dx, dy)
    else if (pointers.size === 2) {
      const after = spread()
      if (before > 0 && after > 0) zoom(before / after)
    }
  }
  const up = (event) => pointers.delete(event.pointerId)
  function wheel(event) {
    event.preventDefault()
    zoom(Math.exp(event.deltaY * 0.001))
  }

  const listeners = {
    pointerdown: down,
    pointermove: move,
    pointerup: up,
    pointercancel: up,
    lostpointercapture: up,
    wheel
  }
  onMounted(() => {
    for (const [name, handler] of Object.entries(listeners)) {
      element.value.addEventListener(name, handler, { passive: name !== 'wheel' })
    }
  })
  onBeforeUnmount(() => {
    for (const [name, handler] of Object.entries(listeners)) {
      element.value?.removeEventListener(name, handler)
    }
  })
}
