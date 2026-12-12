<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useWorkspaceStore } from 'src/stores/workspace';
import PullChart from 'src/components/charts/PullChart.vue';
import FactorChart from 'src/components/charts/FactorChart.vue';
import StackedChart from 'src/components/charts/StackedChart.vue';
import CorrelationChart from 'src/components/charts/CorrelationChart.vue';

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();

const header_height = ref(0);
const toolbar = ref<HTMLElement>();
const toolbar_height = ref(0);
function measure_header(): void {
  header_height.value =
    document.querySelector<HTMLElement>('.q-header')?.offsetHeight ?? 0;
  toolbar_height.value = toolbar.value?.offsetHeight ?? 0;
}
// sizes are 0 while the "Fit Results" section is closed, so they are measured
// again whenever the bar changes size
const resize_observer = new ResizeObserver(measure_header);
onMounted(() => {
  measure_header();
  window.addEventListener('resize', measure_header);
  if (toolbar.value) {
    resize_observer.observe(toolbar.value);
  }
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure_header);
  resize_observer.disconnect();
});
</script>

<template>
  <div class="fit-area">
    <div
      ref="toolbar"
      class="fit-toolbar row items-center"
      :style="{ top: header_height + 'px' }"
    >
      <q-btn
        @click="workspace_store.get_fit_results()"
        :loading="workspace_store.fitting"
        :disable="workspace_store.fitting"
        >{{
          workspace_store.fitted ? 'Reset to fit results' : 'Fit Workspace'
        }}</q-btn
      >
      <div v-if="workspace_store.fitted" class="text-subtitle1">
        Δ(−2 log L):
        {{
          isNaN(workspace_store.likelihood_change)
            ? 'not defined (an expected yield is negative)'
            : workspace_store.likelihood_change.toFixed(2)
        }}
      </div>
    </div>
    <div
      v-if="workspace_store.fitted"
      class="fit-columns"
      :style="{
        height: `calc(100vh - ${header_height + toolbar_height}px)`,
      }"
    >
      <div class="fit-column pulls">
        <PullChart :id="id" />
        <FactorChart
          v-if="workspace_store.shown_factor_indices.length > 0"
          :id="id"
        />
      </div>
      <div class="fit-column data-mc">
        <StackedChart
          v-for="(channel, channel_index) in workspace_store.channels"
          :key="channel.name"
          :id="id"
          :channel_index="channel_index"
          :postfit="true"
        />
      </div>
    </div>
  </div>
  <div v-if="workspace_store.fitted" class="q-mt-xl">
    <CorrelationChart :id="id" />
  </div>
</template>

<style scoped>
.fit-columns {
  display: flex;
  gap: 1em;
}

.fit-column {
  overflow: auto;
  padding-bottom: 0.75em;
}

.pulls {
  flex: none;
}

.data-mc {
  flex: 1;
  min-width: 0;
}

.data-mc :deep(.column > .q-btn) {
  align-self: flex-start;
}

.data-mc :deep(.column > h3) {
  margin-bottom: 0;
  line-height: 1.5;
}

.fit-toolbar {
  position: sticky;
  z-index: 2;
  background: white;
  padding: 0.5em 0;
  gap: 1em;
}
</style>
