<script setup>
// "By Quarter / Date Range" switch with From and To date fields (shown for Date Range).
// Place it inside a <v-row>; it renders <v-col> elements.
defineProps({
  mode: { type: String, default: 'quarter' },
  from: { type: String, default: '' },
  to: { type: String, default: '' }
})
const emit = defineEmits(['update:mode', 'update:from', 'update:to'])
</script>

<template>
  <v-col cols="auto">
    <v-btn-toggle
      :model-value="mode"
      mandatory
      divided
      variant="outlined"
      color="green-darken-1"
      density="comfortable"
      @update:model-value="(value) => value && emit('update:mode', value)"
    >
      <v-btn value="quarter" size="small">By Quarter</v-btn>
      <v-btn value="range" size="small">Date Range</v-btn>
    </v-btn-toggle>
  </v-col>
  <template v-if="mode === 'range'">
    <v-col cols="auto">
      <v-text-field
        class="header-selector"
        type="date"
        label="From"
        :model-value="from"
        :max="to || undefined"
        @update:model-value="(value) => emit('update:from', value || '')"
      />
    </v-col>
    <v-col cols="auto">
      <v-text-field
        class="header-selector"
        type="date"
        label="To"
        :model-value="to"
        :min="from || undefined"
        @update:model-value="(value) => emit('update:to', value || '')"
      />
    </v-col>
  </template>
</template>
