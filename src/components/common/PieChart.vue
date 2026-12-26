<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  // [{ label, value, color }]
  items: { type: Array, default: () => [] }
})

const total = computed(() => props.items.reduce((sum, item) => sum + item.value, 0))
const active = ref(null)

const percent = (value) => {
  if (!total.value) return '0%'
  const share = (value / total.value) * 100
  if (value && share < 0.1) return '<0.1%'
  return `${Number(share.toFixed(1))}%`
}

// Point on the circle (centre 100,100), angle measured clockwise from 12 o'clock
const point = (angle, radius = 96) => [
  100 + radius * Math.sin(angle),
  100 - radius * Math.cos(angle)
]

const slices = computed(() => {
  let start = 0
  return props.items
    .filter((item) => item.value > 0)
    .map((item) => {
      const sweep = (item.value / total.value) * Math.PI * 2
      const end = start + sweep
      const [x1, y1] = point(start)
      const [x2, y2] = point(end)
      const slice = {
        ...item,
        full: item.value === total.value,
        path: `M100 100 L${x1} ${y1} A96 96 0 ${sweep > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`
      }
      start = end
      return slice
    })
})

const summary = computed(() =>
  `${props.title}: ${props.items.map((i) => `${i.label} ${i.value}`).join(', ')}`
)
</script>

<template>
  <v-card variant="outlined" class="pa-4 h-100">
    <h3 class="text-subtitle-1 font-weight-bold">{{ title }}</h3>
    <div class="text-body-2 text-medium-emphasis mb-3">
      {{ total }} {{ total === 1 ? 'document' : 'documents' }}
    </div>

    <svg viewBox="0 0 200 200" class="pie" role="img" :aria-label="summary">
      <circle v-if="!total" cx="100" cy="100" r="96" class="pie-empty" />
      <template v-for="slice in slices" :key="slice.label">
        <component
          :is="slice.full ? 'circle' : 'path'"
          v-bind="slice.full ? { cx: 100, cy: 100, r: 96 } : { d: slice.path }"
          :fill="slice.color"
          class="pie-slice"
          :class="{ 'pie-dimmed': active && active !== slice.label }"
          @mouseenter="active = slice.label"
          @mouseleave="active = null"
        >
          <title>{{ slice.label }}: {{ slice.value }} ({{ percent(slice.value) }})</title>
        </component>
      </template>
    </svg>

    <table class="legend mt-4">
      <tbody>
        <tr
          v-for="item in items"
          :key="item.label"
          :class="{ 'legend-active': active === item.label }"
          @mouseenter="active = item.value ? item.label : null"
          @mouseleave="active = null"
        >
          <td class="swatch-cell"><span class="swatch" :style="{ backgroundColor: item.color }"></span></td>
          <td>{{ item.label }}</td>
          <td class="number font-weight-bold">{{ item.value }}</td>
          <td class="number text-medium-emphasis">{{ percent(item.value) }}</td>
        </tr>
      </tbody>
    </table>
  </v-card>
</template>

<style scoped>
.pie {
  display: block;
  width: 100%;
  max-width: 240px;
  margin: 0 auto;
}
.pie-slice {
  stroke: rgb(var(--v-theme-surface));
  stroke-width: 2;
  stroke-linejoin: round;
  transition: opacity 0.15s;
}
.pie-dimmed {
  opacity: 0.35;
}
.pie-empty {
  fill: none;
  stroke: currentColor;
  stroke-opacity: 0.25;
  stroke-dasharray: 4 4;
}
.legend {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}
.legend td {
  padding: 4px 6px;
}
.legend-active {
  background-color: rgba(var(--v-theme-on-surface), 0.06);
}
.swatch-cell {
  width: 20px;
}
.swatch {
  display: block;
  width: 12px;
  height: 12px;
  border-radius: 3px;
}
.number {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
