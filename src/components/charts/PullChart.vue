<script setup lang="ts">
import { computed } from 'vue';
import { useWorkspaceStore } from 'src/stores/workspace';
import DownloadHelper from 'src/components/DownloadHelper.vue';
import useHighlighted from 'src/composables/useHighlighted';
import { axis_path, round_to_n_digits } from 'src/utils/plots';
import PullChartEntry from 'src/components/charts/PullChartEntry.vue';
import XAxisLabel from 'src/components/charts/XAxisLabel.vue';

const { highlight, unhighlight, ishighlighted, highlighted_index } =
  useHighlighted();

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();

const height_per_entry = 25;

const height = computed(() => {
  return workspace_store.fitresults.labels.length * height_per_entry + 100;
});

const sigma_width = 125;
const two_sigma_width = 2 * sigma_width;
const four_sigma_width = 4 * sigma_width;
// wide enough for the longest parameter name (at most 8 pixels per character)
const ylabel_width = computed(() =>
  Math.max(
    250,
    ...workspace_store.fitresults.labels.map((label) => label.length * 8 + 10)
  )
);
const ylabel_offset = 10;
const width = computed(
  () => four_sigma_width + ylabel_width.value + 2 * ylabel_offset
);

const number_of_ticks = 9;
const x_ticks = [
  ...Array(number_of_ticks)
    .fill(0)
    .map((_, i) => (i * sigma_width) / 2),
];
const xaxis_path = axis_path(
  ylabel_offset,
  height.value - 100,
  4 * sigma_width + ylabel_offset,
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
          v-for="(np, np_index) in workspace_store.fitresults.labels"
          :key="np"
        >
          <PullChartEntry
            :y="np_index * height_per_entry + height_per_entry / 2"
            :x_offset="two_sigma_width + ylabel_offset"
            :sigma_width="sigma_width"
            :np_name="np"
            :bestfit="workspace_store.fitresults.bestfit[np_index]"
            :uncertainty="workspace_store.fitresults.uncertainty[np_index]"
            :isnothighlighted="!ishighlighted(np_index)"
          />
          <!-- transparent rectangle on top of each NP to highlight on mouseover -->
          <rect
            :x="-ylabel_width"
            :y="np_index * height_per_entry"
            :height="height_per_entry"
            :width="width"
            fill-opacity="0"
            stroke-opacity="0"
            stroke="black"
            @mouseover="highlight(np_index)"
            @mouseleave="unhighlight"
            :class="{
              ishighlighted: np_index === highlighted_index,
            }"
          >
            <title>
              {{
                np +
                ': ' +
                round_to_n_digits(
                  workspace_store.fitresults.bestfit[np_index],
                  3
                ) +
                ' &#177; ' +
                round_to_n_digits(
                  workspace_store.fitresults.uncertainty[np_index],
                  3
                )
              }}
            </title>
          </rect>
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
