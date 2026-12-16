<script setup lang="ts">
import { computed } from 'vue';
import { useWorkspaceStore } from 'src/stores/workspace';
import DownloadHelper from 'src/components/DownloadHelper.vue';
import {
  axis_path,
  compact_plot_width,
  compact_row_height,
  format_with_uncertainty,
  label_column_width,
} from 'src/utils/plots';
import PullChartEntry from 'src/components/charts/PullChartEntry.vue';
import XAxisLabel from 'src/components/charts/XAxisLabel.vue';

const props = defineProps<{
  id: number;
  // on narrow screens: the width the chart has to fit into
  compact_width?: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();

const compact = computed(() => props.compact_width !== undefined);
const height_per_entry = computed(() =>
  compact.value ? compact_row_height : 25
);

// normfactors and shapefactors have no prefit uncertainty and are shown in
// the factor chart instead
const height = computed(() => {
  return workspace_store.pull_indices.length * height_per_entry.value + 100;
});

const ylabel_width = computed(() =>
  label_column_width(
    [
      ...workspace_store.pull_indices,
      ...workspace_store.shown_factor_indices,
    ].map((i) => workspace_store.nps.labels[i]),
    compact.value
  )
);
const ylabel_offset = 10;
const sigma_width = computed(() =>
  props.compact_width === undefined
    ? 75
    : compact_plot_width(
        props.compact_width,
        ylabel_width.value,
        ylabel_offset
      ) / 4
);
const two_sigma_width = computed(() => 2 * sigma_width.value);
const four_sigma_width = computed(() => 4 * sigma_width.value);
const value_x = computed(() => four_sigma_width.value + ylabel_offset + 15);
const value_width = 110;
const width = computed(() =>
  compact.value
    ? ylabel_width.value + value_x.value
    : ylabel_width.value + value_x.value + value_width
);

const centre_x = computed(() => two_sigma_width.value + ylabel_offset);
function to_x(np_index: number): (value: number) => number {
  const { centre, sigma } = workspace_store.pull_scales[np_index];
  const [x0, w] = [centre_x.value, sigma_width.value];
  return (value) => x0 + ((value - centre) / sigma) * w;
}
function from_x(np_index: number): (x: number) => number {
  const { centre, sigma } = workspace_store.pull_scales[np_index];
  const [x0, w] = [centre_x.value, sigma_width.value];
  return (x) => centre + (sigma * (x - x0)) / w;
}
function format(
  np_index: number
): (value: number, uncertainty: number) => string {
  const { centre, sigma } = workspace_store.pull_scales[np_index];
  return (value, uncertainty) =>
    format_with_uncertainty((value - centre) / sigma, uncertainty / sigma);
}

const number_of_ticks = 9;
// on narrow screens only the whole numbers are labelled
const labelled = (i_tick: number) => !compact.value || i_tick % 2 === 1;
const xaxis_path = computed(() =>
  axis_path(
    ylabel_offset,
    height.value - 100,
    four_sigma_width.value + ylabel_offset,
    Array.from(
      { length: number_of_ticks },
      (_, i) => (i * sigma_width.value) / 2
    ),
    true,
    true
  )
);
</script>

<template>
  <div>
    <DownloadHelper :svg_id="'pullchart' + workspace_store.name" :id="id" />
    <svg
      :width="width"
      :height="height"
      :id="'svg_pullchart' + workspace_store.name"
      class="draggable-chart"
    >
      <g :transform="`translate(${ylabel_width}, 10)`">
        <rect
          :x="ylabel_offset"
          :width="four_sigma_width"
          :height="height - 100"
          fill="yellow"
        />
        <rect
          :x="sigma_width + ylabel_offset"
          :width="two_sigma_width"
          :height="height - 100"
          fill="green"
        />
        <line
          :x1="two_sigma_width + ylabel_offset"
          :x2="two_sigma_width + ylabel_offset"
          y1="0"
          :y2="height - 100"
          stroke="black"
          stroke-dasharray="8"
        />
        <template
          v-for="(np_index, row) in workspace_store.pull_indices"
          :key="workspace_store.nps.labels[np_index]"
        >
          <PullChartEntry
            :id="id"
            :y="row * height_per_entry + height_per_entry / 2"
            :to_x="to_x(np_index)"
            :from_x="from_x(np_index)"
            :x_min="centre_x - two_sigma_width"
            :x_max="centre_x + two_sigma_width"
            :label_width="ylabel_width"
            :value_x="value_x"
            :format="format(np_index)"
            :np_index="np_index"
            :row_height="height_per_entry"
            :compact="compact"
          />
        </template>
        <path fill="none" stroke="black" :d="xaxis_path"></path>
        <text
          v-for="i_tick in number_of_ticks"
          v-show="labelled(i_tick)"
          :key="'tick' + i_tick"
          :x="ylabel_offset + ((i_tick - 1) * sigma_width) / 2"
          :y="height - 80"
          text-anchor="middle"
        >
          {{ (i_tick - 5) / 2 }}
        </text>
        <XAxisLabel :x="ylabel_offset + two_sigma_width" :y="height - 60">
          (&#920;&#770; - &#920;)/&#916;&#920;
        </XAxisLabel>
      </g>
    </svg>
  </div>
</template>

<style scoped>
/* horizontal drags move parameters instead of scrolling (on touch screens) */
.draggable-chart {
  touch-action: pan-y;
}
</style>
