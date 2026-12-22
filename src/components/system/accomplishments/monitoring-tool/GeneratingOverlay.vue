<script setup>
defineProps({
  show: { type: Boolean, default: false },
});
</script>

<template>
  <v-overlay :model-value="show" persistent class="align-center justify-center">
    <v-card class="pa-6 text-center" min-width="220" role="status">
      <v-progress-circular indeterminate color="green-darken-1" size="56" width="5" />
      <div class="mt-4 text-body-1">Generating table...</div>
    </v-card>
  </v-overlay>
</template>
