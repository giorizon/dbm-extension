<script setup>
import { onMounted, ref } from 'vue'
import '@/assets/dashboard.css'
import PieChart from '@/components/common/PieChart.vue'
import { supabase } from '@/utils/supabase'
import { FAD_CATEGORIES, TECHNICAL_CATEGORIES, countByCategory, fetchProcessRows } from '@/utils/dmsStatus'

const loading = ref(false)
const errorMessage = ref('')
const fadCounts = ref(null)
const technicalCounts = ref(null)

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
  } catch (error) {
    console.error('Error loading DMS status counts:', error)
    errorMessage.value = `Could not load the DMS status counts. ${error.message || ''}`
  } finally {
    loading.value = false
  }
}

onMounted(loadCounts)
</script>

<template>
  <v-card-text>
    <div class="d-flex align-center justify-space-between flex-wrap ga-2 mb-4">
      <h2>Admin Dashboard</h2>
      <v-btn variant="outlined" prepend-icon="mdi-refresh" :loading="loading" @click="loadCounts">
        Refresh
      </v-btn>
    </div>

    <v-alert v-if="errorMessage" type="error" variant="tonal" class="mb-4">{{ errorMessage }}</v-alert>
    <v-progress-linear v-if="loading" indeterminate class="mb-4" />

    <v-row>
      <v-col v-if="fadCounts" cols="12" md="6">
        <PieChart title="FAD DMS by status" :items="fadCounts" />
      </v-col>
      <v-col v-if="technicalCounts" cols="12" md="6">
        <PieChart title="Technical DMS by status" :items="technicalCounts" />
      </v-col>
    </v-row>
  </v-card-text>
</template>
