import { ref } from 'vue'
import { loadMine, rememberMuseum, forgetMuseum } from '../utils/mine.js'

/** The list of museums created in this browser (see utils/mine.js). */
export function useMine() {
  const list = ref([...loadMine()])
  const error = ref('')

  const warn = (stored) => {
    error.value = stored
      ? ''
      : "Brauzer xotirasi yopiq (maxfiy rejim bo'lishi mumkin): tahrirlash kaliti saqlanmaydi, sahifani yopsangiz muzeyni tahrirlay olmaysiz."
  }
  const refresh = () => (list.value = [...loadMine()])

  return {
    list,
    error,
    add(museum) {
      warn(rememberMuseum(museum))
      refresh()
    },
    remove(code) {
      warn(forgetMuseum(code))
      refresh()
    }
  }
}
