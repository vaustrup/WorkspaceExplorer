<script setup lang="ts">
import { useQuasar } from 'quasar';

defineProps<{
  height: string;
}>();

const $q = useQuasar();
</script>

<template>
  <div>
    <!-- phones: the charts fit the screen width and are shown one below the other -->
    <div v-if="$q.screen.lt.sm" class="column no-wrap q-my-md">
      <slot></slot>
    </div>
    <q-scroll-area
      v-else
      :style="
        'height: ' +
        height +
        'px; max-width: calc(100vw-2em); width: 100%; margin-top: 1em; margin-bottom: 1em;'
      "
    >
      <div class="row no-wrap justify-around">
        <slot></slot>
      </div>
    </q-scroll-area>
  </div>
</template>
