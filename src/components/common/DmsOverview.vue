<script setup>
import { computed, onMounted, ref } from 'vue'
import PieChart from '@/components/common/PieChart.vue'
import StatCard from '@/components/common/StatCard.vue'
import { supabase } from '@/utils/supabase'
import {
  FAD_CATEGORIES,
  TECHNICAL_CATEGORIES,
  countByCategory,
  fetchProcessRows,
  rowsOfDocumentsAssignedTo,
  rowsOfDocumentsAtLevels
} from '@/utils/dmsStatus'

const props = defineProps({
  title: { type: String, default: 'DMS Overview' },
  // Which processes to show: 'fad', 'technical' or both
  sources: { type: Array, default: () => ['fad', 'technical'] },
  // true = only documents that are or were assigned to the logged-in user
  mine: { type: Boolean, default: false },
  // Given: only documents with a row at one of these levels (instead of going by owner)
  levels: { type: Array, default: null }
})

// Hide / Show for the statistics, remembered in this browser
const HIDDEN_KEY = 'dmsOverviewHidden'
const readHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) === 'true'
  } catch {
    return false
  }
}
const hidden = ref(readHidden())
const toggleHidden = () => {
  hidden.value = !hidden.value
  try {
    localStorage.setItem(HIDDEN_KEY, String(hidden.value))
  } catch {
    // Storage blocked: the button still works until the page is reloaded
  }
}

// Wording under the cards and charts
const scope = computed(() => {
  if (props.levels) return { caption: 'secretary documents', total: ', under the Secretary', chart: 'Documents under the Secretary' }
  if (props.mine) return { caption: 'your documents', total: ', assigned to you', chart: 'Documents assigned to you' }
  return { caption: 'all documents', total: '', chart: 'Documents' }
})

const SOURCES = {
  fad: { name: 'FAD', table: 'scoreboard_fad_process', categories: FAD_CATEGORIES },
  technical: { name: 'Technical', table: 'scoreboard_technical_process', categories: TECHNICAL_CATEGORIES }
}

const loading = ref(false)
const errorMessage = ref('')
// [{ key, name, counts }], one per process shown
const charts = ref([])
const updatedAt = ref('')

// Number of documents in one category of a chart, or in all of them when no label is given
const count = (counts, label) =>
  counts.filter((c) => !label || c.label === label).reduce((sum, c) => sum + c.value, 0)

// The cards above the charts: the processes shown, added together
const stats = computed(() => {
  if (!charts.value.length) return []
  const all = charts.value.reduce((sum, chart) => sum + count(chart.counts), 0)
  const single = charts.value.length === 1
  return [
    { label: 'Total documents', icon: 'mdi-file-document-multiple-outline', color: '#6366f1' },
    { label: 'Pending', category: 'Pending', icon: 'mdi-timer-sand', color: '#2a78d6' },
    { label: 'Released', category: 'Released', icon: 'mdi-check-circle-outline', color: '#1baf7a' },
    { label: 'Archived', category: 'Archived', icon: 'mdi-archive-outline', color: '#eda100' }
  ].map((card) => {
    const parts = charts.value.map((chart) => ({ label: chart.name, value: count(chart.counts, card.category) }))
    const value = parts.reduce((sum, part) => sum + part.value, 0)
    const percent = all ? Math.round((value / all) * 100) : 0
    return {
      label: card.label,
      icon: card.icon,
      color: card.color,
      value,
      caption: card.category
        ? `${percent}% of ${scope.value.caption}`
        : `${charts.value.map((chart) => chart.name).join(' and ')}${scope.value.total}`,
      // With one process there is nothing to split
      breakdown: single ? [] : parts
    }
  })
})

const currentUserId = async () => {
  const { data, error } = await supabase.auth.getUser()
  // Never fall back to everyone's documents when the user is unknown
  if (error || !data?.user?.id) throw error || new Error('No logged-in user.')
  return data.user.id
}

const loadCounts = async () => {
  loading.value = true
  errorMessage.value = ''
  try {
    const userId = props.mine && !props.levels ? await currentUserId() : null
    charts.value = await Promise.all(
      props.sources.map(async (key) => {
        const { name, table, categories } = SOURCES[key]
        let rows = await fetchProcessRows(supabase, table)
        if (props.levels) rows = rowsOfDocumentsAtLevels(rows, props.levels)
        else if (userId) rows = rowsOfDocumentsAssignedTo(rows, userId)
        return { key, name, counts: countByCategory(rows, categories) }
      })
    )
    updatedAt.value = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  } catch (error) {
    console.error('Error loading DMS status counts:', error)
    errorMessage.value = `Could not load the DMS status counts. ${error.message || ''}`
  } finally {
    loading.value = false
  }
}

onMounted(loadCounts)

// Lets a dashboard recount after it changes a document's status
defineExpose({ reload: loadCounts })
</script>

<template>
  <div class="dms-overview">
    <div class="d-flex align-center justify-space-between flex-wrap ga-3" :class="{ 'mb-5': !hidden }">
      <div>
        <h2 class="dashboard-title">{{ title }}</h2>
        <div class="dashboard-subtitle">
          DMS processing overview<span v-if="updatedAt"> · Updated {{ updatedAt }}</span>
        </div>
      </div>
      <div class="d-flex ga-2">
        <v-btn
          variant="text"
          rounded="lg"
          class="text-none"
          :prepend-icon="hidden ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
          :aria-expanded="!hidden"
          @click="toggleHidden"
        >
          {{ hidden ? 'Show' : 'Hide' }}
        </v-btn>
        <v-btn
          variant="tonal"
          color="primary"
          rounded="lg"
          class="text-none"
          prepend-icon="mdi-refresh"
          :loading="loading"
          @click="loadCounts"
        >
          Refresh
        </v-btn>
      </div>
    </div>

    <v-expand-transition>
      <div v-show="!hidden">
        <v-alert v-if="errorMessage" type="error" variant="tonal" rounded="lg" class="mb-4">{{ errorMessage }}</v-alert>

        <!-- Placeholders while loading for the first time -->
        <v-row v-if="loading && !stats.length">
          <v-col v-for="n in 4" :key="n" cols="12" sm="6" lg="3">
            <v-skeleton-loader type="article" />
          </v-col>
        </v-row>

        <template v-if="stats.length">
          <v-row>
            <v-col v-for="stat in stats" :key="stat.label" cols="12" sm="6" lg="3">
              <StatCard v-bind="stat" />
            </v-col>
          </v-row>

          <v-row>
            <v-col v-for="chart in charts" :key="chart.key" cols="12" :lg="charts.length > 1 ? 6 : 12">
              <PieChart
                :title="`${chart.name} DMS`"
                :subtitle="`${scope.chart}, by latest status`"
                :items="chart.counts"
              />
            </v-col>
          </v-row>
        </template>
      </div>
    </v-expand-transition>
  </div>
</template>

<style scoped>
.dashboard-title {
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.dashboard-subtitle {
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), 0.56);
}
</style>
