<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import { useWorkspaceStore } from 'src/stores/workspace';
import DownloadHelper from 'src/components/DownloadHelper.vue';
import {
  axis_path,
  compact_label_length,
  label_column_width,
  max_label_length,
  short_label,
} from 'src/utils/plots';

const props = defineProps<{
  id: number;
}>();

const workspace_store = useWorkspaceStore(props.id)();
const $q = useQuasar();

// highlight NPs on mouseover
const state = reactive({
  highlighted_np_index1: -999,
  highlighted_np_index2: -999,
});

function highlight(index1: number, index2: number): void {
  state.highlighted_np_index1 = index1;
  state.highlighted_np_index2 = index2;
}

function unhighlight(): void {
  if (popup.value) {
    return;
  }
  state.highlighted_np_index1 = -999;
  state.highlighted_np_index2 = -999;
}

// touch screens have no hover: tapping a cell shows its correlation in a
// pop-up, which closes on the next tap or scroll
const popup = ref<{
  np1_index: number;
  np2_index: number;
  style: Record<string, string>;
} | null>(null);

function show_popup(
  event: PointerEvent,
  np1_index: number,
  np2_index: number
): void {
  if (event.pointerType === 'mouse') {
    return;
  }
  const { clientX: x, clientY: y } = event;
  // on the side of the tap with more room
  const style: Record<string, string> =
    x > window.innerWidth / 2
      ? { right: `${window.innerWidth - x}px` }
      : { left: `${x}px` };
  if (y > window.innerHeight / 2) {
    style.bottom = `${window.innerHeight - y + 12}px`;
  } else {
    style.top = `${y + 12}px`;
  }
  close_popup();
  highlight(np1_index, np2_index);
  popup.value = { np1_index, np2_index, style };
  // added after this tap has finished
  setTimeout(() => {
    document.addEventListener('pointerdown', close_popup, true);
    document.addEventListener('scroll', close_popup, true);
  });
}

function close_popup(): void {
  document.removeEventListener('pointerdown', close_popup, true);
  document.removeEventListener('scroll', close_popup, true);
  if (popup.value) {
    popup.value = null;
    unhighlight();
  }
}

onBeforeUnmount(close_popup);

const correlation_threshold = 0.1;

const correlated_nps = computed(() => {
  const correlated = new Set<number>();
  for (
    let index1 = 0;
    index1 < workspace_store.fitresults.correlations.length - 1;
    index1++
  ) {
    for (
      let index2 = index1 + 1;
      index2 < workspace_store.fitresults.correlations[index1].length;
      index2++
    ) {
      // correlation to itself is always 1
      if (index1 === index2) {
        continue;
      }
      // only show NPs with a correlation coefficient higher than the threshold wrt to at least one other NP
      if (
        Math.abs(workspace_store.fitresults.correlations[index1][index2]) <
        correlation_threshold
      ) {
        continue;
      }
      correlated.add(index1);
      correlated.add(index2);
    }
  }
  return [...correlated].sort((a, b) => a - b);
});

const size = 25;
const label_offset = 10;
const zlabel_size = 40;
const n = computed(() => correlated_nps.value.length);
const label_length = computed(() =>
  $q.screen.lt.sm ? compact_label_length : max_label_length
);
const label = (np_index: number) =>
  short_label(workspace_store.fitresults.labels[np_index], label_length.value);
// as wide as the longest (shortened) name, for both axes
const label_size = computed(
  () =>
    label_column_width(
      correlated_nps.value.map((i) => workspace_store.fitresults.labels[i]),
      false,
      label_length.value
    ) - 12
);
const matrix_size = computed(() => n.value * size);
const height = computed(
  () => matrix_size.value + label_size.value + 2 * label_offset
);
// space between the matrix and the colour scale
const zaxis_gap = 40;
// left edge of the colour scale
const zaxis_x = computed(
  () => label_size.value + label_offset + matrix_size.value + zaxis_gap
);
const width = computed(
  () => zaxis_x.value + size + 2 * label_offset + zlabel_size
);
// the colour scale's sticky strip starts halfway into the gap and covers
// the column names below it
const zstrip_x = computed(() => zaxis_x.value - zaxis_gap / 2);

function get_correlation(np1_index: number, np2_index: number): number {
  return workspace_store.fitresults.correlations[np1_index][np2_index];
}

function get_color(np1_index: number, np2_index: number): string {
  if (np1_index === np2_index) {
    return 'white';
  }
  const correlation = get_correlation(np1_index, np2_index);
  if (correlation <= 0) {
    return 'red';
  }
  return 'blue';
}

function get_opacity(np1_index: number, np2_index: number): number {
  if (np1_index === np2_index) {
    return 0;
  }
  return Math.abs(get_correlation(np1_index, np2_index));
}

const ztick = [1.0, 0.75, 0.5, 0.25, 0.0, -0.25, -0.5, -0.75, -1.0];
const zaxis_path = computed(() =>
  axis_path(
    zaxis_x.value + size,
    0,
    matrix_size.value,
    ztick.map((_, i) => (i * matrix_size.value) / (ztick.length - 1)),
    false,
    false
  )
);

// the axes are shown again in strips that stick to the edges of the
// scrolling area (as copies, with <use>, of the parts of the chart)
const part_id = (part: string) => `correlationchart-${props.id}-${part}`;
const grey_unless = (highlighted: boolean) =>
  highlighted ? undefined : 'grey';
</script>

<template>
  <div>
    <Teleport to="body">
      <div v-if="popup" class="correlation-popup" :style="popup.style">
        <div>{{ workspace_store.fitresults.labels[popup.np1_index] }}</div>
        <div>{{ workspace_store.fitresults.labels[popup.np2_index] }}</div>
        <div class="text-weight-bold">
          Correlation:
          {{ get_correlation(popup.np1_index, popup.np2_index).toFixed(3) }}
        </div>
      </div>
    </Teleport>
    <DownloadHelper
      :svg_id="'correlationchart' + workspace_store.name"
      :id="id"
    />
    <div class="correlation-scroll">
      <div class="correlation-layers">
        <svg
          :width="width"
          :height="height"
          :id="'svg_correlationchart' + workspace_store.name"
        >
          <defs>
            <linearGradient
              :id="part_id('gradient')"
              x1="0"
              x2="0"
              y1="1"
              y2="0"
            >
              <stop offset="0%" stop-color="red" stop-opacity="1" />
              <stop offset="50%" stop-color="white" stop-opacity="0" />
              <stop offset="100%" stop-color="blue" stop-opacity="1" />
            </linearGradient>
          </defs>
          <g :transform="'translate(0,' + label_offset + ')'">
            <template v-for="(np1_index, index1) in correlated_nps">
              <rect
                v-for="(np2_index, index2) in correlated_nps"
                :key="
                  workspace_store.fitresults.labels[np1_index] +
                  workspace_store.fitresults.labels[np2_index]
                "
                :fill="get_color(np1_index, np2_index)"
                :fill-opacity="get_opacity(np1_index, np2_index)"
                :height="size"
                :width="size"
                :x="size * index2 + label_size + label_offset"
                :y="size * index1"
                stroke-opacity="0"
                stroke="black"
                @mouseover="highlight(np1_index, np2_index)"
                @pointerup="show_popup($event, np1_index, np2_index)"
                @mouseleave="unhighlight"
                :class="{
                  ishighlighted:
                    np1_index === state.highlighted_np_index1 &&
                    np2_index === state.highlighted_np_index2,
                }"
              >
                <title>
                  {{
                    'NP1: ' +
                    workspace_store.fitresults.labels[np1_index] +
                    '\nNP2: ' +
                    workspace_store.fitresults.labels[np2_index] +
                    '\nCorrelation: ' +
                    get_correlation(np1_index, np2_index)
                  }}
                </title>
              </rect>
            </template>
          </g>
          <g
            :id="part_id('ylabels')"
            :transform="'translate(0,' + label_offset + ')'"
          >
            <text
              v-for="(np1_index, index1) in correlated_nps"
              :key="'ylabel' + np1_index"
              :x="label_size"
              text-anchor="end"
              :y="size * index1 + 0.5 * size"
              dominant-baseline="middle"
              :fill="
                grey_unless(
                  np1_index === state.highlighted_np_index1 ||
                    state.highlighted_np_index1 === -999
                )
              "
            >
              <title>{{ workspace_store.fitresults.labels[np1_index] }}</title>
              {{ label(np1_index) }}
            </text>
          </g>
          <g
            :id="part_id('xlabels')"
            :transform="'translate(0,' + label_offset + ')'"
          >
            <text
              v-for="(np2_index, index2) in correlated_nps"
              :key="'xlabel' + np2_index"
              :x="-matrix_size - label_offset"
              text-anchor="end"
              :y="label_size + label_offset + size * index2 + 0.5 * size"
              dominant-baseline="middle"
              transform="rotate(-90)"
              :fill="
                grey_unless(
                  np2_index === state.highlighted_np_index2 ||
                    state.highlighted_np_index2 === -999
                )
              "
            >
              <title>{{ workspace_store.fitresults.labels[np2_index] }}</title>
              {{ label(np2_index) }}
            </text>
          </g>
          <g
            :id="part_id('zaxis')"
            :transform="'translate(0,' + label_offset + ')'"
          >
            <rect
              :x="zaxis_x"
              y="0"
              :width="size"
              :height="matrix_size"
              :fill="`url(#${part_id('gradient')})`"
            />
            <path fill="none" stroke="#000" :d="zaxis_path"></path>
            <text
              v-for="(tick, index) of ztick"
              :key="'ztick' + tick"
              :x="zaxis_x + label_offset + size"
              :y="(index * matrix_size) / (ztick.length - 1)"
              dominant-baseline="middle"
            >
              {{ tick }}
            </text>
          </g>
        </svg>
        <svg
          class="sticky-left"
          :width="label_size + label_offset"
          :height="matrix_size + label_offset"
        >
          <rect width="100%" height="100%" fill="white" />
          <use :href="'#' + part_id('ylabels')" />
        </svg>
        <svg
          class="sticky-right"
          :width="width - zstrip_x"
          :height="height"
          :viewBox="`${zstrip_x} 0 ${width - zstrip_x} ${height}`"
        >
          <rect :x="zstrip_x" width="100%" height="100%" fill="white" />
          <use :href="'#' + part_id('zaxis')" />
        </svg>
        <svg
          class="sticky-bottom"
          :width="width"
          :height="label_size + label_offset"
          :viewBox="`0 ${height - label_size - label_offset} ${width} ${
            label_size + label_offset
          }`"
        >
          <rect
            :y="height - label_size - label_offset"
            width="100%"
            height="100%"
            fill="white"
          />
          <use :href="'#' + part_id('xlabels')" />
        </svg>
        <div
          class="sticky-corner"
          :style="{
            width: label_size + label_offset + 'px',
            height: label_size + label_offset + 'px',
          }"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
rect.ishighlighted {
  stroke-opacity: 1;
}

text {
  transition: fill 0.5s ease;
}

.correlation-popup {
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

/* scrolls in both directions, with the axes sticking to its edges */
.correlation-scroll {
  overflow: auto;
  max-width: 100%;
  width: fit-content;
  max-height: 85dvh;
}

.correlation-layers {
  display: grid;
  width: max-content;
}

.correlation-layers > * {
  grid-area: 1 / 1;
}

.sticky-left {
  position: sticky;
  left: 0;
  align-self: start;
  z-index: 1;
}

.sticky-right {
  position: sticky;
  right: 0;
  align-self: start;
  justify-self: end;
  /* above the column names */
  z-index: 2;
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
