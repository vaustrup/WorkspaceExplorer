<script setup lang="ts">
import { computed } from 'vue';
import { useWorkspaceStore } from 'src/stores/workspace';
import DownloadHelper from 'src/components/DownloadHelper.vue';
import useHighlighted from 'src/composables/useHighlighted';
import {
  axis_path,
  format_with_uncertainty,
  label_column_width,
  round_to_n_digits,
} from 'src/utils/plots';
import PullChartEntry from 'src/components/charts/PullChartEntry.vue';
import XAxisLabel from 'src/components/charts/XAxisLabel.vue';

const { highlight, unhighlight, ishighlighted, highlighted_index } =
  useHighlighted();

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();

const height_per_entry = 25;

// normfactors and shapefactors have no prefit uncertainty and are shown in
// the factor chart instead
const height = computed(() => {
  return workspace_store.pull_indices.length * height_per_entry + 100;
});

const sigma_width = 75;
const two_sigma_width = 2 * sigma_width;
const four_sigma_width = 4 * sigma_width;
const ylabel_width = computed(() =>
  label_column_width(
    [
      ...workspace_store.pull_indices,
      ...workspace_store.shown_factor_indices,
    ].map((i) => workspace_store.nps.labels[i])
  )
);
const ylabel_offset = 10;
const value_x = four_sigma_width + ylabel_offset + 15;
const value_width = 110;
const width = computed(() => ylabel_width.value + value_x + value_width);

const centre_x = two_sigma_width + ylabel_offset;
function to_x(np_index: number): (value: number) => number {
  const { centre, sigma } = workspace_store.pull_scales[np_index];
  return (value) => centre_x + ((value - centre) / sigma) * sigma_width;
}
function from_x(np_index: number): (x: number) => number {
  const { centre, sigma } = workspace_store.pull_scales[np_index];
  return (x) => centre + (sigma * (x - centre_x)) / sigma_width;
}
function format(
  np_index: number
): (value: number, uncertainty: number) => string {
  const { centre, sigma } = workspace_store.pull_scales[np_index];
  return (value, uncertainty) =>
    format_with_uncertainty((value - centre) / sigma, uncertainty / sigma);
}

const number_of_ticks = 9;
const x_ticks = [
  ...Array(number_of_ticks)
    .fill(0)
    .map((_, i) => (i * sigma_width) / 2),
];
const xaxis_path = axis_path(
  ylabel_offset,
  height.value - 100,
  four_sigma_width + ylabel_offset,
  x_ticks,
  true,
  true
);
</script>

<template>
  <div>
    <DownloadHelper :svg_id="'pullchart' + workspace_store.name" :id="id" />
    <svg
      :width="width"
      :height="height"
      :id="'svg_pullchart' + workspace_store.name"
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
            :isnothighlighted="!ishighlighted(np_index)"
          />
        </template>
        <path fill="none" stroke="black" :d="xaxis_path"></path>
        <text
          v-for="i_tick in number_of_ticks"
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
circle.isnothighlighted {
  fill-opacity: 0.3;
  transition: fill-opacity 0.5s ease;
}

line.isnothighlighted {
  stroke-opacity: 0.3;
  transition: fill-opacity 0.5s ease;
}

text.isnothighlighted {
  fill: grey;
  transition: fill 0.5s ease;
}

rect.ishighlighted {
  stroke-opacity: 1;
}
</style>
