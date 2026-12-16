<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useWorkspaceStore } from 'src/stores/workspace';
import DownloadHelper from 'src/components/DownloadHelper.vue';
import useHighlighted from 'src/composables/useHighlighted';
import { shorten_string } from 'src/utils/strings';
import { linear_scale, axis_path, text_width } from 'src/utils/plots';
import LegendEntry from 'src/components/charts/LegendEntry.vue';
import XAxisLabel from './XAxisLabel.vue';

const { highlight, unhighlight, ishighlighted } = useHighlighted();

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();

// define plot style
const bar_height = 35;
const padding = 5;
const number_of_ticks = 6;
const x_label_offset = 15;
const y_label_offset = 10;
const x_title_offset = 30;
const legend_entry_height = 25;
const legend_width = 150;
const right_margin = 20;

// the chart adapts to the width it has: on narrow screens the legend goes
// below the bars, and the bars get the width that is left
const root = ref<HTMLElement>();
// until measured (the chart is hidden while its section is closed)
const available_width = ref(1000);
const observer = new ResizeObserver(() => {
  available_width.value = root.value?.clientWidth || available_width.value;
});
onMounted(() => root.value && observer.observe(root.value));
onBeforeUnmount(() => observer.disconnect());

const label_length = computed(() => (available_width.value < 600 ? 14 : 25));
const channel_label = (title: string) =>
  shorten_string(title, label_length.value);
const label_width = computed(
  () =>
    Math.ceil(
      Math.max(
        50,
        ...workspace_store.channels.map((c) =>
          text_width(channel_label(c.title))
        )
      )
    ) +
    y_label_offset +
    5
);
const legend_below = computed(
  () => available_width.value < label_width.value + 500 + 50 + legend_width
);
const x_range = computed(() =>
  legend_below.value
    ? Math.max(150, available_width.value - label_width.value - right_margin)
    : 500
);
const width = computed(() =>
  legend_below.value
    ? label_width.value + x_range.value + right_margin
    : label_width.value + x_range.value + 50 + legend_width
);

const offset =
  (bar_height + padding) * workspace_store.channels.length + padding;
// below the axis and its title
const legend_y = offset + x_title_offset + 25;

function legend_position(process_index: number): { x: number; y: number } {
  return legend_below.value
    ? { x: 0, y: legend_y + legend_entry_height * process_index }
    : { x: x_range.value + 50, y: legend_entry_height * process_index };
}

// create strings for path of axes
const y_ticks = Array.from(
  { length: workspace_store.channels.length },
  (_, i) => (i + 0.5) * bar_height + (i + 1) * padding
);
const yaxis_path = axis_path(0, 0, offset, y_ticks, false, true);

const xaxis_path = computed(() =>
  axis_path(
    0,
    offset,
    x_range.value,
    Array.from(
      { length: number_of_ticks },
      (_, i) => i * (x_range.value / (number_of_ticks - 1))
    ),
    true,
    true
  )
);

// the height of the plot should be at least the height of the bars corresponding to the different channels
// but it also has to be large enough to contain all legend entries
const height = computed(() => {
  const legend_height =
    workspace_store.number_of_processes * legend_entry_height;
  return legend_below.value
    ? legend_y + legend_height + 10
    : Math.max(workspace_store.channels.length * 50 + 50, legend_height);
});
</script>

<template>
  <div ref="root" class="chart-root">
    <DownloadHelper
      :svg_id="'normalizedbarchart' + workspace_store.name"
      :id="id"
    />
    <svg
      :width="width"
      :height="height"
      :id="'svg_normalizedbarchart' + workspace_store.name"
    >
      <g :transform="`translate(${label_width}, 10)`">
        <template
          v-for="(channel, channel_index) in workspace_store.channels"
          :key="'channel' + channel_index.toString()"
        >
          <rect
            v-for="(process, process_index) in channel.normalized_stacked_data
              .processes"
            :key="'process' + process_index.toString()"
            :height="bar_height"
            :width="
              linear_scale(
                channel.normalized_stacked_data.processes[0].low,
                channel.normalized_stacked_data.processes[
                  workspace_store.number_of_processes - 1
                ].high,
                0,
                x_range
              ) *
              (process.high - process.low)
            "
            :x="
              linear_scale(
                channel.normalized_stacked_data.processes[0].low,
                channel.normalized_stacked_data.processes[
                  workspace_store.number_of_processes - 1
                ].high,
                0,
                x_range
              ) * process.low
            "
            :y="(bar_height + padding) * channel_index + padding"
            :fill="workspace_store.colors[process.name]"
            :class="{
              isnothighlighted: !ishighlighted(process_index),
            }"
            @mouseover="highlight(process_index)"
            @mouseleave="unhighlight"
          />
        </template>
        <path fill="none" stroke="#000" :d="yaxis_path"></path>
        <text
          v-for="(channel, channel_index) in workspace_store.channels"
          :key="channel.name"
          :x="-y_label_offset"
          :y="
            (channel_index + 1) * padding + (channel_index + 0.5) * bar_height
          "
          dominant-baseline="middle"
          text-anchor="end"
        >
          {{ channel_label(channel.title) }}
          <title>
            {{ channel.title }}
          </title>
        </text>
        <path fill="none" stroke="#000" :d="xaxis_path"></path>
        <text
          v-for="tick in number_of_ticks"
          :key="tick"
          :y="
            (bar_height + padding) * workspace_store.channels.length +
            padding +
            x_label_offset
          "
          :x="(tick - 1) * 20 * linear_scale(0, 100, 0, x_range)"
          dominant-baseline="middle"
          text-anchor="middle"
        >
          {{ (tick - 1) * 20 }}
        </text>
        <XAxisLabel
          :y="
            (bar_height + padding) * workspace_store.channels.length +
            padding +
            x_title_offset
          "
          :x="50 * linear_scale(0, 100, 0, x_range)"
        >
          Relative Contributions in %
        </XAxisLabel>
        <LegendEntry
          v-for="(process, process_index) in workspace_store.process_names"
          :key="process"
          :size="20"
          :color="workspace_store.colors[process]"
          :x="legend_position(process_index).x"
          :y="legend_position(process_index).y"
          :isnothighlighted="!ishighlighted(process_index)"
          :title="workspace_store.process_titles[process]"
          @mouseover="highlight(process_index)"
          @mouseleave="unhighlight"
        />
      </g>
    </svg>
  </div>
</template>

<style scoped>
/* takes the width it is given, so that the chart (sized to that width) can
never widen the page */
.chart-root {
  contain: inline-size;
  overflow-x: auto;
}

rect.isnothighlighted {
  fill-opacity: 0.5;
  transition: fill-opacity 0.5s ease;
}
text.isnothighlighted {
  fill: grey;
  transition: fill 0.5s ease;
}
</style>
