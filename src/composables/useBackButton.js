import { watch, onMounted, onBeforeUnmount } from 'vue'

/** Makes the Android back button close an open panel instead of leaving the museum. */
export function useBackButton(isOpen, close) {
  let pushed = false
  const onPop = () => {
    if (!pushed) return
    pushed = false
    close()
  }
  watch(isOpen, (open) => {
    if (open && !pushed) {
      pushed = true
      // Keeps the router's own state, so Vue Router does not mistake this step for a page change.
      history.pushState({ ...history.state, panel: true }, '')
    } else if (!open && pushed) {
      pushed = false
      history.back()
    }
  })
  onMounted(() => window.addEventListener('popstate', onPop))
  onBeforeUnmount(() => window.removeEventListener('popstate', onPop))
}
