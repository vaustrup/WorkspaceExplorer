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

// Normfactors and shapefactors: parameters without prefit uncertainty, so
// they are shown with their values instead of as pulls. They can be dragged
// within their bounds and the axis, like the pulls.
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
const ylabel_offset = 10;

const height = computed(
  () =>
    workspace_store.shown_factor_indices.length * height_per_entry.value + 100
);
// the same for the pull and factor charts, so that their axes line up
const ylabel_width = computed(() =>
  label_column_width(
    [
      ...workspace_store.pull_indices,
      ...workspace_store.shown_factor_indices,
    ].map((i) => workspace_store.nps.labels[i]),
    compact.value
  )
);
// as wide as the pull chart's axis
const plot_width = computed(() =>
  props.compact_width === undefined
    ? 300
    : compact_plot_width(props.compact_width, ylabel_width.value, ylabel_offset)
);
// numerical value and uncertainty, right of the plot (or below the name)
const value_x = computed(() => ylabel_offset + plot_width.value + 15);
const value_width = 110;
const width = computed(() =>
  compact.value
    ? ylabel_width.value + value_x.value
    : ylabel_width.value + value_x.value + value_width
);

const format = format_with_uncertainty;

// a step of 1, 2 or 5 times a power of ten, for at most max_ticks ticks
// (fewer on narrow screens)
function tick_step(range: number, max_ticks: number): number {
  const power = 10 ** Math.floor(Math.log10(range / 4));
  return [1, 2, 5, 10, 20]
    .map((f) => f * power)
    .find((s) => range / s <= max_ticks)!;
}

const max_value = 10;
const axis = computed(() => {
  let high = 2;
  for (const i of workspace_store.shown_factor_indices) {
    high = Math.max(high, 1.1 * workspace_store.fitresults.bestfit[i]);
  }
  high = Math.min(high, max_value);
  const step = tick_step(high, compact.value ? 5 : 10);
  high = Math.min(Math.ceil(high / step) * step, max_value);
  const ticks = [];
  for (let tick = 0; tick <= high + step / 2; tick += step) {
    // toPrecision removes rounding errors such as 0.6000000000000001
    ticks.push(Number((Math.round(tick / step) * step).toPrecision(12)));
  }
  return { low: 0, high, ticks };
});

function to_x(value: number): number {
  const { low, high } = axis.value;
  return ylabel_offset + ((value - low) / (high - low)) * plot_width.value;
}
function from_x(x: number): number {
  const { low, high } = axis.value;
  return low + ((x - ylabel_offset) / plot_width.value) * (high - low);
}

function x_limits(np_index: number): [number, number] {
  const [lower, upper] = workspace_store.parameter_bounds(
    workspace_store.nps.labels[np_index]
  );
  return [
    to_x(Math.max(lower, axis.value.low)),
    to_x(Math.min(upper, axis.value.high)),
  ];
}

const xaxis_path = computed(() =>
  axis_path(
    ylabel_offset,
    height.value - 100,
    plot_width.value + ylabel_offset,
    axis.value.ticks.map((tick) => to_x(tick) - ylabel_offset),
    true,
    true
  )
);
</script>

<template>
  <div>
    <DownloadHelper :svg_id="'factorchart' + workspace_store.name" :id="id" />
    <svg
      :width="width"
      :height="height"
      :id="'svg_factorchart' + workspace_store.name"
      class="draggable-chart"
    >
      <g :transform="`translate(${ylabel_width}, 10)`">
        <line
          :x1="to_x(1)"
          :x2="to_x(1)"
          y1="0"
          :y2="height - 100"
          stroke="black"
          stroke-dasharray="8"
        />
        <template
          v-for="(np_index, row) in workspace_store.shown_factor_indices"
          :key="workspace_store.nps.labels[np_index]"
        >
          <PullChartEntry
            :id="id"
            :y="row * height_per_entry + height_per_entry / 2"
            :to_x="to_x"
            :from_x="from_x"
            :x_min="x_limits(np_index)[0]"
            :x_max="x_limits(np_index)[1]"
            :label_width="ylabel_width"
            :value_x="value_x"
            :format="format"
            :np_index="np_index"
            :row_height="height_per_entry"
            :compact="compact"
          />
        </template>
        <path fill="none" stroke="black" :d="xaxis_path"></path>
        <text
          v-for="tick in axis.ticks"
          :key="'tick' + tick"
          :x="to_x(tick)"
          :y="height - 80"
          text-anchor="middle"
        >
          {{ tick }}
        </text>
        <XAxisLabel :x="ylabel_offset + plot_width / 2" :y="height - 60">
          &#920;&#770;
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
