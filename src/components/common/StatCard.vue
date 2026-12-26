<script setup>
defineProps({
  label: { type: String, required: true },
  value: { type: Number, required: true },
  icon: { type: String, required: true },
  color: { type: String, required: true },
  // Small line under the number, e.g. the share of all documents
  caption: { type: String, default: '' },
  // [{ label, value }] shown along the bottom, e.g. FAD and Technical
  breakdown: { type: Array, default: () => [] }
})
</script>

<template>
  <div class="stat-card" :style="{ '--accent': color }">
    <div class="stat-top">
      <span class="stat-label">{{ label }}</span>
      <span class="stat-icon"><v-icon :icon="icon" size="20" /></span>
    </div>
    <div class="stat-value">{{ value.toLocaleString() }}</div>
    <div class="stat-caption">{{ caption }}</div>
    <div v-if="breakdown.length" class="stat-breakdown">
      <span v-for="part in breakdown" :key="part.label">
        {{ part.label }} <strong>{{ part.value.toLocaleString() }}</strong>
      </span>
    </div>
  </div>
</template>

<style scoped>
.stat-card {
  height: 100%;
  padding: 20px;
  border-radius: 16px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  background:
    radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, var(--accent) 14%, transparent), transparent 60%),
    rgb(var(--v-theme-surface));
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05), 0 8px 24px -16px rgba(16, 24, 40, 0.18);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}
.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 2px 4px rgba(16, 24, 40, 0.06), 0 16px 32px -18px rgba(16, 24, 40, 0.28);
}
.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.stat-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), 0.64);
}
.stat-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: var(--accent);
  background: color-mix(in srgb, var(--accent) 14%, transparent);
}
.stat-value {
  margin-top: 8px;
  font-size: 2.25rem;
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: -0.02em;
}
.stat-caption {
  min-height: 1.25rem;
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), 0.56);
}
.stat-breakdown {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), 0.64);
}
.stat-breakdown strong {
  color: rgb(var(--v-theme-on-surface));
}
</style>
