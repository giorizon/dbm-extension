<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  // [{ label, value, color }]
  items: { type: Array, default: () => [] }
})

const total = computed(() => props.items.reduce((sum, item) => sum + item.value, 0))
const active = ref(null)
const activeItem = computed(() => props.items.find((item) => item.label === active.value))

const share = (value) => (total.value ? (value / total.value) * 100 : 0)
const percent = (value) => {
  if (value && share(value) < 0.1) return '<0.1%'
  return `${Number(share(value).toFixed(1))}%`
}

// Each slice is a piece of one ring. The circle's length is set to 100, so a dash is a percentage.
const slices = computed(() => {
  const visible = props.items.filter((item) => item.value > 0)
  const gap = visible.length > 1 ? 0.6 : 0
  let start = 0
  return visible.map((item) => {
    const length = share(item.value)
    const dash = Math.max(length - gap, 0.4)
    const slice = { ...item, dash: `${dash} ${100 - dash}`, offset: -start }
    start += length
    return slice
  })
})

const summary = computed(() =>
  `${props.title}: ${props.items.map((i) => `${i.label} ${i.value}`).join(', ')}`
)
</script>

<template>
  <div class="chart-card">
    <h3 class="chart-title">{{ title }}</h3>
    <div class="chart-subtitle">{{ subtitle }}</div>

    <div class="chart-body">
      <div class="donut">
        <svg viewBox="0 0 120 120" role="img" :aria-label="summary">
          <circle cx="60" cy="60" r="50" class="donut-track" />
          <g transform="rotate(-90 60 60)">
            <circle
              v-for="slice in slices"
              :key="slice.label"
              cx="60"
              cy="60"
              r="50"
              pathLength="100"
              class="donut-slice"
              :class="{ 'donut-dimmed': active && active !== slice.label }"
              :stroke="slice.color"
              :stroke-dasharray="slice.dash"
              :stroke-dashoffset="slice.offset"
              @mouseenter="active = slice.label"
              @mouseleave="active = null"
            >
              <title>{{ slice.label }}: {{ slice.value }} ({{ percent(slice.value) }})</title>
            </circle>
          </g>
        </svg>
        <!-- Total in the middle; the hovered category while pointing at one -->
        <div class="donut-center">
          <span class="donut-value">{{ (activeItem ? activeItem.value : total).toLocaleString() }}</span>
          <span class="donut-label">{{ activeItem ? activeItem.label : 'Documents' }}</span>
        </div>
      </div>

      <ul class="legend">
        <li
          v-for="item in items"
          :key="item.label"
          :class="{ 'legend-active': active === item.label }"
          @mouseenter="active = item.label"
          @mouseleave="active = null"
        >
          <div class="legend-line">
            <span class="dot" :style="{ backgroundColor: item.color }"></span>
            <span class="legend-name">{{ item.label }}</span>
            <span class="legend-count">{{ item.value.toLocaleString() }}</span>
            <span class="legend-percent">{{ percent(item.value) }}</span>
          </div>
          <div class="bar">
            <div class="bar-fill" :style="{ width: share(item.value) + '%', backgroundColor: item.color }"></div>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.chart-card {
  height: 100%;
  padding: 24px;
  border-radius: 16px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05), 0 8px 24px -16px rgba(16, 24, 40, 0.18);
  container-type: inline-size;
}
.chart-title {
  font-size: 1rem;
  font-weight: 600;
}
.chart-subtitle {
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), 0.56);
}
.chart-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  margin-top: 20px;
}
/* Donut beside the legend when the card is wide enough */
@container (min-width: 460px) {
  .chart-body {
    flex-direction: row;
  }
}
.donut {
  position: relative;
  flex: 0 0 200px;
  width: 200px;
  height: 200px;
}
.donut svg {
  width: 100%;
  height: 100%;
}
.donut-track {
  fill: none;
  stroke: rgba(var(--v-theme-on-surface), 0.06);
  stroke-width: 14;
}
.donut-slice {
  fill: none;
  stroke-width: 14;
  transition: opacity 0.15s ease, stroke-width 0.15s ease;
}
.donut-slice:hover {
  stroke-width: 17;
}
.donut-dimmed {
  opacity: 0.3;
}
.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.donut-value {
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
}
.donut-label {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), 0.56);
}
.legend {
  flex: 1;
  width: 100%;
  padding: 0;
  list-style: none;
}
.legend li {
  padding: 8px 10px;
  border-radius: 10px;
  transition: background-color 0.15s ease;
}
.legend-active {
  background-color: rgba(var(--v-theme-on-surface), 0.04);
}
.legend-line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.legend-name {
  flex: 1;
}
.legend-count {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.legend-percent {
  min-width: 48px;
  text-align: right;
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), 0.56);
  font-variant-numeric: tabular-nums;
}
.bar {
  height: 4px;
  margin-top: 6px;
  border-radius: 4px;
  background: rgba(var(--v-theme-on-surface), 0.06);
  overflow: hidden;
}
.bar-fill {
  height: 100%;
  border-radius: 4px;
  transition: width 0.4s ease;
}
</style>
