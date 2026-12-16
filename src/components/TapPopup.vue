<script setup lang="ts">
import type { ITapPopup } from 'src/composables/useTapPopup';

defineProps<{
  popup: ITapPopup | null;
}>();
</script>

<template>
  <Teleport to="body">
    <div v-if="popup" class="tap-popup" :style="popup.style">
      <div
        v-for="(line, index) in popup.lines"
        :key="index"
        :class="{ 'text-weight-bold': index === popup.lines.length - 1 }"
      >
        {{ line }}
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.tap-popup {
  position: fixed;
  z-index: 3000;
  max-width: 80vw;
  padding: 0.5em 0.75em;
  background: white;
  border: 1px solid #ccc;
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
  overflow-wrap: anywhere;
}
</style>
