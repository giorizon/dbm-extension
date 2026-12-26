<script setup>
import { computed, onMounted, ref } from 'vue'
import PieChart from '@/components/common/PieChart.vue'
import StatCard from '@/components/common/StatCard.vue'
import { supabase } from '@/utils/supabase'
import { FAD_CATEGORIES, TECHNICAL_CATEGORIES, countByCategory, fetchProcessRows } from '@/utils/dmsStatus'

defineProps({
  title: { type: String, default: 'DMS Overview' }
})

const loading = ref(false)
const errorMessage = ref('')
const fadCounts = ref(null)
const technicalCounts = ref(null)
const updatedAt = ref('')

// Number of documents in one category of a chart, or in all of them when no label is given
const count = (counts, label) =>
  counts.filter((c) => !label || c.label === label).reduce((sum, c) => sum + c.value, 0)

// The cards above the charts: FAD and Technical added together
const stats = computed(() => {
  if (!fadCounts.value || !technicalCounts.value) return []
  const all = count(fadCounts.value) + count(technicalCounts.value)
  return [
    { label: 'Total documents', icon: 'mdi-file-document-multiple-outline', color: '#6366f1' },
    { label: 'Pending', category: 'Pending', icon: 'mdi-timer-sand', color: '#2a78d6' },
    { label: 'Released', category: 'Released', icon: 'mdi-check-circle-outline', color: '#1baf7a' },
    { label: 'Archived', category: 'Archived', icon: 'mdi-archive-outline', color: '#eda100' }
  ].map((card) => {
    const fad = count(fadCounts.value, card.category)
    const technical = count(technicalCounts.value, card.category)
    const value = fad + technical
    const percent = all ? Math.round((value / all) * 100) : 0
    return {
      label: card.label,
      icon: card.icon,
      color: card.color,
      value,
      caption: card.category ? `${percent}% of all documents` : 'FAD and Technical',
      breakdown: [
        { label: 'FAD', value: fad },
        { label: 'Technical', value: technical }
      ]
    }
  })
})

const loadCounts = async () => {
  loading.value = true
  errorMessage.value = ''
  try {
    const [fadRows, technicalRows] = await Promise.all([
      fetchProcessRows(supabase, 'scoreboard_fad_process'),
      fetchProcessRows(supabase, 'scoreboard_technical_process')
    ])
    fadCounts.value = countByCategory(fadRows, FAD_CATEGORIES)
    technicalCounts.value = countByCategory(technicalRows, TECHNICAL_CATEGORIES)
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
    <div class="d-flex align-center justify-space-between flex-wrap ga-3 mb-5">
      <div>
        <h2 class="dashboard-title">{{ title }}</h2>
        <div class="dashboard-subtitle">
          DMS processing overview<span v-if="updatedAt"> · Updated {{ updatedAt }}</span>
        </div>
      </div>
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
        <v-col cols="12" lg="6">
          <PieChart title="FAD DMS" subtitle="Documents by latest status" :items="fadCounts" />
        </v-col>
        <v-col cols="12" lg="6">
          <PieChart title="Technical DMS" subtitle="Documents by latest status" :items="technicalCounts" />
        </v-col>
      </v-row>
    </template>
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
