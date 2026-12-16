<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import { useWorkspaceStore } from 'src/stores/workspace';
import DownloadHelper from 'src/components/DownloadHelper.vue';
import TapPopup from 'src/components/TapPopup.vue';
import useAvailableWidth from 'src/composables/useAvailableWidth';
import useTapPopup from 'src/composables/useTapPopup';
import { shorten_string } from 'src/utils/strings';
import { text_width } from 'src/utils/plots';

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();

// define color scheme
const colors: { [key: string]: string } = {
  lumi: 'rgb(85,85,85)', // dark gray
  staterror: 'rgb(230,159,0)', // orange
  normsys: 'rgb(86,180,233)', // sky blue
  histosys: 'rgb(240,228,66)', // yellow
  shapesys: 'rgb(204,121,167)', // reddish purple
  shapefactor: 'rgb(0,114,178)', // blue
  normhisto: 'rgb(0,158,115)', // blueish green
  normfactor: 'rgb(213,94,0)', // vermilion
  none: 'rgb(255,255,255)', // white
};

const modifier_type_strings: { [key: string]: string } = {
  lumi: 'luminosity', // dark gray
  staterror: 'staterror', // orange
  normsys: 'normsys', // sky blue
  histosys: 'histosys', // yellow
  shapesys: 'shapesys', // reddish purple
  shapefactor: 'shapefactor', // blue
  normhisto: 'normsys+histosys', // blueish green
  normfactor: 'normfactor', // vermilion
  none: 'none', // white
};

const modifier_type_names: string[] = Object.keys(colors);

// plot style
const half_size = 10;
const size = 2 * half_size;
const padding = 40;
const label_offset = 10;
const legend_row_gap = 8;

const $q = useQuasar();
const root = ref<HTMLElement>();
const available_width = useAvailableWidth(root, 1000);
// shorter names on phones
const max_characters = computed(() => ($q.screen.lt.sm ? 14 : 18));
const process_label = (name: string) =>
  shorten_string(workspace_store.process_titles[name], max_characters.value);
const modifier_label = (name: string) =>
  $q.screen.lt.sm ? shorten_string(name, max_characters.value) : name;

const ylabel_length = computed(
  () =>
    Math.ceil(
      Math.max(
        0,
        ...workspace_store.process_names.map((name) =>
          text_width(process_label(name))
        )
      )
    ) + 4
);
const xlabel_length = computed(
  () =>
    Math.ceil(
      Math.max(
        0,
        ...workspace_store.modifier_names.map((name) =>
          text_width(modifier_label(name))
        )
      )
    ) + 4
);

// the legend wraps into rows to fit the available width; on phones it starts
// at the left edge instead of above the matrix
const legend_types = modifier_type_names.filter((name) => name !== 'none');
const legend_spacing = computed(
  () =>
    Math.ceil(
      Math.max(
        ...legend_types.map((name) => text_width(modifier_type_strings[name]))
      )
    ) +
    size +
    3 * label_offset
);
const legend_x = computed(() =>
  $q.screen.lt.sm ? 0 : ylabel_length.value + label_offset
);
const legend_columns = computed(() =>
  Math.max(
    1,
    Math.min(
      legend_types.length,
      Math.floor(
        (available_width.value - legend_x.value) / legend_spacing.value
      )
    )
  )
);
const legend_rows = computed(() =>
  Math.ceil(legend_types.length / legend_columns.value)
);
const legend_width = computed(
  () => legend_x.value + legend_columns.value * legend_spacing.value
);
function legend_position(index: number): { x: number; y: number } {
  return {
    x: legend_x.value + (index % legend_columns.value) * legend_spacing.value,
    y: Math.floor(index / legend_columns.value) * (size + legend_row_gap),
  };
}
const legend_height = computed(
  () =>
    legend_rows.value * size +
    (legend_rows.value - 1) * legend_row_gap +
    padding
);

const plot_height = computed(() => {
  let height =
    (workspace_store.channels.length - 1) * padding + legend_height.value;
  for (const channel of workspace_store.channels) {
    height += channel.samples.length * size;
  }
  return height;
});
const height = computed(
  () => plot_height.value + xlabel_length.value + label_offset
);

// positions of rects
const x_pos = computed(() =>
  workspace_store.modifier_names.map(
    (_, index) => index * size + ylabel_length.value + label_offset
  )
);

const y_pos = computed(() => {
  const positions: number[][] = [];
  let channel_offset = 0;
  for (const channel of workspace_store.channels) {
    positions.push(
      channel.samples.map(
        (_, index) => index * size + channel_offset + legend_height.value
      )
    );
    channel_offset += channel.samples.length * size + padding;
  }
  return positions;
});

// make interactive
const state = reactive({
  highlight_mode: false,
  channel_index: -999,
  sample_index: -999,
  modifier_index: -999,
});

const highlighted_channel = computed(() => {
  return workspace_store.channels[state.channel_index];
});

const highlighted_sample = computed(() => {
  return highlighted_channel.value.samples[state.sample_index];
});

const highlighted_modifier = computed(() => {
  return workspace_store.modifier_names[state.modifier_index];
});

const highlighted_modifier_types = computed(() => {
  return highlighted_channel.value.modifier_types[
    highlighted_sample.value.name
  ];
});

const highlighted_modifier_type = computed(() => {
  return highlighted_modifier_types.value[highlighted_modifier.value];
});

function turn_on(): void {
  state.highlight_mode = true;
}

function turn_off(): void {
  state.highlight_mode = false;
  state.channel_index = -999;
  state.sample_index = -999;
  state.modifier_index = -999;
}

function highlight(
  channel_index: number,
  sample_index: number,
  modifier_index: number
): void {
  state.channel_index = channel_index;
  state.sample_index = sample_index;
  state.modifier_index = modifier_index;
}

// the process names on the left are followed by the modifier columns, or the
// legend if that is wider
const width = computed(() =>
  Math.max(
    ylabel_length.value +
      label_offset +
      workspace_store.modifier_names.length * size,
    legend_width.value
  )
);

// shown in grey while another cell is highlighted
const grey_unless = (highlighted: boolean) =>
  state.highlight_mode && !highlighted ? 'grey' : undefined;
const legend_greyed = (type_name: string) =>
  state.channel_index !== -999 && highlighted_modifier_type.value !== type_name;

// touch screens: tapping a cell shows what the hover tooltip shows
const { popup, show: show_popup } = useTapPopup(turn_off);
function on_cell_tap(
  event: PointerEvent,
  channel_index: number,
  sample_index: number,
  modifier_index: number
): void {
  const channel = workspace_store.channels[channel_index];
  const sample = channel.samples[sample_index];
  const modifier = workspace_store.modifier_names[modifier_index];
  const shown = show_popup(event, [
    `Channel: ${channel.title}`,
    `Sample: ${workspace_store.process_titles[sample.name]}`,
    `Modifier: ${modifier}`,
    `Type: ${
      modifier_type_strings[channel.modifier_types[sample.name][modifier]]
    }`,
  ]);
  if (shown) {
    turn_on();
    highlight(channel_index, sample_index, modifier_index);
  }
}

// the axes are shown again in strips that stick to the edges of the
// scrolling area (as copies, with <use>, of the parts of the chart)
const part_id = (part: string) => `modifierstructure-${props.id}-${part}`;
// the process names start below the legend
const ylabels_top = computed(() => legend_height.value - padding);
</script>

<template>
  <div ref="root" class="chart-root">
    <TapPopup :popup="popup" />
    <div class="modifier-scroll">
      <div class="modifier-layers">
        <svg
          :width="width"
          :height="height"
          :id="'svg_modifierstructure' + workspace_store.name"
        >
          <!-- legend -->
          <g :id="part_id('legend')">
            <template
              v-for="(type_name, type_index) in legend_types"
              :key="type_name"
            >
              <rect
                :fill="colors[type_name]"
                :fill-opacity="legend_greyed(type_name) ? 0.5 : undefined"
                :height="size"
                :width="size"
                :x="legend_position(type_index).x"
                :y="legend_position(type_index).y"
              />
              <text
                :x="legend_position(type_index).x + size + label_offset"
                :y="legend_position(type_index).y + half_size"
                dominant-baseline="middle"
                text-anchor="begin"
                :fill="legend_greyed(type_name) ? 'grey' : undefined"
              >
                {{ modifier_type_strings[type_name] }}
              </text>
            </template>
          </g>

          <g @mouseover="turn_on" @mouseleave="turn_off">
            <!-- the first rect covers the whole area of the plot and is necessary to avoid rerendering everything when the mouse is on whitespace between rects -->
            <rect
              opacity="0"
              x="0"
              :y="legend_height - label_offset"
              :height="plot_height"
              :width="width"
            />
            <!-- to avoid unnecessary rerendering, the structure is duplicated: once in case the mouse is over the chart area and once when it is outside -->
            <!-- highlight mode is turned is turned on when the mouse enters the area of the chart -->
            <template v-if="!state.highlight_mode">
              <template
                v-for="(channel, channel_index) in workspace_store.channels"
                :key="channel.name"
              >
                <template
                  v-for="(sample, sample_index) in channel.samples"
                  :key="sample.name"
                >
                  <rect
                    v-for="(
                      modifier_name, modifier_index
                    ) in workspace_store.modifier_names"
                    :key="modifier_name"
                    :width="size"
                    :height="size"
                    :x="x_pos[modifier_index]"
                    :y="y_pos[channel_index][sample_index]"
                    :fill="
                      colors[channel.modifier_types[sample.name][modifier_name]]
                    "
                    @pointerup="
                      on_cell_tap(
                        $event,
                        channel_index,
                        sample_index,
                        modifier_index
                      )
                    "
                  />
                </template>
              </template>
            </template>
            <template v-else>
              <template
                v-for="(channel, channel_index) in workspace_store.channels"
                :key="channel.name"
              >
                <template
                  v-for="(sample, sample_index) in channel.samples"
                  :key="sample.name"
                >
                  <rect
                    v-for="(
                      modifier_name, modifier_index
                    ) in workspace_store.modifier_names"
                    :key="modifier_name"
                    :width="size"
                    :height="size"
                    :x="x_pos[modifier_index]"
                    :y="y_pos[channel_index][sample_index]"
                    :fill="
                      colors[channel.modifier_types[sample.name][modifier_name]]
                    "
                    fill-opacity="0.3"
                    @mouseenter="
                      highlight(channel_index, sample_index, modifier_index)
                    "
                    @pointerup="
                      on_cell_tap(
                        $event,
                        channel_index,
                        sample_index,
                        modifier_index
                      )
                    "
                  />
                </template>
              </template>
            </template>
            <!-- highlight rects corresponding to modifiers for the same sample and channel as the one the mouse is over -->
            <template v-if="state.channel_index !== -999">
              <rect
                v-for="(
                  modifier_name, modifier_index
                ) in workspace_store.modifier_names"
                :key="modifier_name"
                :width="size"
                :height="size"
                :x="x_pos[modifier_index]"
                :y="y_pos[state.channel_index][state.sample_index]"
                :fill="colors[highlighted_modifier_types[modifier_name]]"
                fill-opacity="0.5"
                @mouseenter="
                  highlight(
                    state.channel_index,
                    state.sample_index,
                    modifier_index
                  )
                "
                @pointerup="
                  on_cell_tap(
                    $event,
                    state.channel_index,
                    state.sample_index,
                    modifier_index
                  )
                "
              />
              <!-- highlight rects corresponding to samples with the same modifier as the one the mouse is over -->
              <template
                v-for="(channel, channel_index) in workspace_store.channels"
                :key="channel.name"
              >
                <rect
                  v-for="(sample, sample_index) in channel.samples"
                  :key="sample.name"
                  :width="size"
                  :height="size"
                  :x="x_pos[state.modifier_index]"
                  :y="y_pos[channel_index][sample_index]"
                  :fill="
                    colors[
                      channel.modifier_types[
                        channel.samples[sample_index].name
                      ][highlighted_modifier]
                    ]
                  "
                  fill-opacity="0.5"
                  @mouseenter="
                    highlight(channel_index, sample_index, state.modifier_index)
                  "
                  @pointerup="
                    on_cell_tap(
                      $event,
                      channel_index,
                      sample_index,
                      state.modifier_index
                    )
                  "
                />
              </template>
              <!-- highlight the rect the mouse hovers above -->
              <rect
                :width="size"
                :height="size"
                :x="x_pos[state.modifier_index]"
                :y="y_pos[state.channel_index][state.sample_index]"
                stroke="black"
                :fill="colors[highlighted_modifier_type]"
              >
                <title>
                  {{
                    'Channel: ' +
                    highlighted_channel.name +
                    '\nSample: ' +
                    workspace_store.process_titles[highlighted_sample.name] +
                    '\nModifier: ' +
                    highlighted_modifier +
                    '\nType: ' +
                    modifier_type_strings[highlighted_modifier_type]
                  }}
                </title>
              </rect>
            </template>
          </g>

          <!-- channel and process names -->
          <g :id="part_id('ylabels')">
            <template
              v-for="(channel, channel_index) in workspace_store.channels"
              :key="channel.name"
            >
              <!-- hides the channel name of the scrolling chart below the sticky copy -->
              <rect
                x="0"
                :y="y_pos[channel_index][0] - padding + 2"
                :width="width"
                :height="padding - 4"
                fill="white"
                pointer-events="none"
              />
              <text
                x="0"
                :y="y_pos[channel_index][0] - 0.5 * padding"
                font-size="1.5em"
                dominant-baseline="middle"
                :fill="grey_unless(state.channel_index === channel_index)"
              >
                {{ channel.title }}
              </text>
              <text
                v-for="(sample, sample_index) in channel.samples"
                :key="sample.name"
                :x="ylabel_length"
                :y="y_pos[channel_index][sample_index] + half_size"
                dominant-baseline="middle"
                text-anchor="end"
                :fill="
                  grey_unless(
                    state.sample_index === sample_index &&
                      state.channel_index === channel_index
                  )
                "
              >
                {{ process_label(sample.name) }}
                <title>
                  {{ workspace_store.process_titles[sample.name] }}
                </title>
              </text>
            </template>
          </g>

          <!-- names of the modifiers as x-axis labels -->
          <g :id="part_id('xlabels')">
            <text
              v-for="(
                modifier_name, modifier_index
              ) in workspace_store.modifier_names"
              :key="modifier_name"
              :x="-plot_height - label_offset"
              :y="x_pos[modifier_index] + half_size"
              transform="rotate(-90)"
              dominant-baseline="middle"
              text-anchor="end"
              :fill="grey_unless(state.modifier_index === modifier_index)"
            >
              {{ modifier_label(modifier_name) }}
              <title>{{ modifier_name }}</title>
            </text>
          </g>
        </svg>
        <svg
          class="sticky-left"
          :width="legend_width"
          :height="ylabels_top"
          :viewBox="`0 0 ${legend_width} ${ylabels_top}`"
        >
          <rect width="100%" height="100%" fill="white" />
          <use :href="'#' + part_id('legend')" />
        </svg>
        <svg
          class="sticky-left labels"
          :width="ylabel_length + label_offset"
          :height="plot_height - ylabels_top"
          :viewBox="`0 ${ylabels_top} ${ylabel_length + label_offset} ${
            plot_height - ylabels_top
          }`"
          :style="{ marginTop: ylabels_top + 'px' }"
        >
          <rect :y="ylabels_top" width="100%" height="100%" fill="white" />
          <use :href="'#' + part_id('ylabels')" />
        </svg>
        <svg
          class="sticky-bottom"
          :width="width"
          :height="xlabel_length + label_offset"
          :viewBox="`0 ${plot_height} ${width} ${xlabel_length + label_offset}`"
        >
          <rect :y="plot_height" width="100%" height="100%" fill="white" />
          <use :href="'#' + part_id('xlabels')" />
        </svg>
        <div
          class="sticky-corner"
          :style="{
            width: ylabel_length + label_offset + 'px',
            height: xlabel_length + label_offset + 'px',
          }"
        />
      </div>
    </div>
    <DownloadHelper
      :svg_id="'modifierstructure' + workspace_store.name"
      :id="id"
    />
  </div>
</template>

<style scoped>
/* takes the width it is given, so that the chart cannot widen the page */
.chart-root {
  contain: inline-size;
}

/* scrolls in both directions, with the names sticking to its edges */
.modifier-scroll {
  overflow: auto;
  max-width: 100%;
  width: fit-content;
  max-height: 85dvh;
}

.modifier-layers {
  display: grid;
  width: max-content;
}

.modifier-layers > * {
  grid-area: 1 / 1;
}

.sticky-left {
  position: sticky;
  left: 0;
  align-self: start;
  z-index: 1;
}

/* the channel names reach beyond the process names */
.sticky-left.labels {
  overflow: visible;
}

.sticky-bottom {
  position: sticky;
  bottom: 0;
  align-self: end;
  z-index: 1;
}

.sticky-corner {
  position: sticky;
  left: 0;
  bottom: 0;
  align-self: end;
  background: white;
  z-index: 2;
}
</style>
