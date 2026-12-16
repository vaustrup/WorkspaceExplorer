<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import { useQuasar } from 'quasar';
import { useWorkspaceStore } from 'src/stores/workspace';
import PullChart from 'src/components/charts/PullChart.vue';
import FactorChart from 'src/components/charts/FactorChart.vue';
import StackedChart from 'src/components/charts/StackedChart.vue';
import CorrelationChart from 'src/components/charts/CorrelationChart.vue';

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();
const $q = useQuasar();
type Column = 'pulls' | 'data-mc';
// phones show one column at a time, as part of the page
const shown_column = ref<Column>('pulls');
const fit_area = ref<HTMLElement>();
// each column keeps its scroll position (down the page and sideways)
const positions = { pulls: { x: 0, y: 0 }, 'data-mc': { x: 0, y: 0 } };
const column_element = (column: Column) =>
  fit_area.value?.querySelector<HTMLElement>(`.fit-column.${column}`);
watch(shown_column, async (column: Column, previous: Column) => {
  const top = fit_area.value?.getBoundingClientRect().top ?? 0;
  positions[previous] = {
    x: column_element(previous)?.scrollLeft ?? 0,
    y: Math.max(0, header_height.value - top),
  };
  await nextTick();
  const { x, y } = positions[column];
  // measured again: the page may have become shorter and scrolled up
  const new_top = fit_area.value?.getBoundingClientRect().top ?? 0;
  // the page only scrolls while the toolbar sticks, i.e. inside the columns
  if (top < header_height.value) {
    window.scrollBy(0, new_top - header_height.value + y);
  }
  const element = column_element(column);
  if (element) {
    element.scrollLeft = x;
  }
});

// on phones the pull and factor charts are fitted into the column's width
const pulls_column = ref<HTMLElement>();
const pulls_width = ref(0);
const column_observer = new ResizeObserver(() => {
  // 0 while the column is hidden: the charts keep their size meanwhile
  pulls_width.value = pulls_column.value?.clientWidth || pulls_width.value;
});
// the column only exists once the workspace is fitted
watch(pulls_column, (element, previous) => {
  if (previous) {
    column_observer.unobserve(previous);
  }
  if (element) {
    column_observer.observe(element);
  }
});
const compact_width = computed(() =>
  $q.screen.lt.sm && pulls_width.value > 0 ? pulls_width.value : undefined
);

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
  column_observer.disconnect();
});
</script>

<template>
  <div
    ref="fit_area"
    class="fit-area"
    :class="{ narrow: $q.screen.lt.sm }"
  >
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
      <q-btn-toggle
        v-if="workspace_store.fitted && $q.screen.lt.sm"
        v-model="shown_column"
        :options="[
          { label: 'Pulls', value: 'pulls' },
          { label: 'Data/MC', value: 'data-mc' },
        ]"
        no-caps
        unelevated
        toggle-color="primary"
      />
    </div>
    <div
      v-if="workspace_store.fitted"
      class="fit-columns"
      :class="{ narrow: $q.screen.lt.sm }"
      :style="
        $q.screen.lt.sm
          ? {}
          : { height: `calc(100vh - ${header_height + toolbar_height}px)` }
      "
    >
      <div
        v-show="!$q.screen.lt.sm || shown_column === 'pulls'"
        ref="pulls_column"
        class="fit-column pulls"
      >
        <FactorChart
          v-if="workspace_store.shown_factor_indices.length > 0"
          :id="id"
          :compact_width="compact_width"
        />
        <PullChart :id="id" :compact_width="compact_width" />
      </div>
      <div
        v-show="!$q.screen.lt.sm || shown_column === 'data-mc'"
        class="fit-column data-mc"
      >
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
  <div
    v-if="workspace_store.fitted"
    class="q-mt-xl"
    :class="{ 'narrow-scroll': $q.screen.lt.sm }"
  >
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

/* phones: wide charts scroll sideways instead of widening the page (the
fit area itself must not scroll, or the toolbar would not stick) */
.fit-area.narrow {
  contain: inline-size;
}

.narrow-scroll {
  contain: inline-size;
  overflow-x: auto;
}

/* phones: the shown column is part of the page and only scrolls sideways */
.narrow .fit-column {
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  overflow-y: hidden;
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
