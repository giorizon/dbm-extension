// Search box filtering for the dashboard tables.
// Every word typed must appear somewhere in the row's visible columns (any order, any case).
import { computed, ref } from 'vue'

export const useTableSearch = (rows, fields) => {
  const search = ref('')

  const filtered = computed(() => {
    const words = (search.value ?? '').toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return rows.value

    return rows.value.filter((row) => {
      const text = fields
        .map((field) => (typeof field === 'function' ? field(row) : row[field]))
        .join(' ')
        .toLowerCase()
      return words.every((word) => text.includes(word))
    })
  })

  return { search, filtered }
}
