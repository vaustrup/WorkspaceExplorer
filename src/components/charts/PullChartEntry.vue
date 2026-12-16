<script setup lang="ts">
import { useWorkspaceStore } from 'src/stores/workspace';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  compact_label_length,
  max_label_length,
  short_label,
} from 'src/utils/plots';

const props = defineProps<{
  id: number;
  np_index: number;
  y: number;
  to_x: (value: number) => number;
  from_x: (x: number) => number;
  x_min: number;
  x_max: number;
  label_width: number;
  value_x: number;
  format: (value: number, uncertainty: number) => string;
  row_height: number;
  // the value goes below the name instead of right of the plot
  compact: boolean;
}>();

const workspace_store = useWorkspaceStore(props.id)();

const value = computed(() => workspace_store.nps.bestfit[props.np_index]);
// once a parameter is moved, a hollow marker stays at its fit value
const fit_value = computed(
  () => workspace_store.fitresults.bestfit[props.np_index]
);
const moved = computed(() => value.value !== fit_value.value);
const fit_x = computed(() => props.to_x(fit_value.value));
const uncertainty = computed(
  () => workspace_store.nps.uncertainty[props.np_index]
);

// follows resets and changes of the axis (e.g. when the window is resized)
watch(
  () => props.to_x(value.value),
  (x) => {
    x_position.value = x;
  }
);

const in_range = computed(() => {
  const x = props.to_x(value.value);
  return x >= props.x_min - 0.5 && x <= props.x_max + 0.5;
});
function clamp_x(x: number): number {
  return Math.min(Math.max(x, props.x_min), props.x_max);
}

const np_name = workspace_store.nps.labels[props.np_index];

const label = computed(() =>
  short_label(np_name, props.compact ? compact_label_length : max_label_length)
);
const is_cut = computed(() => label.value !== np_name);
const scrolling = ref(false);
const scroll_text = ref<SVGTextElement>();
const shift = ref(0);
const clip_id = `np-label-clip-${props.id}-${props.np_index}`;
async function start_scroll(): Promise<void> {
  if (!is_cut.value) {
    return;
  }
  scrolling.value = true;
  await nextTick();
  const length = scroll_text.value?.getComputedTextLength() ?? 0;
  shift.value = Math.min(0, props.label_width - 10 - length);
}
function stop_scroll(): void {
  scrolling.value = false;
}
const scroll_duration = computed(() => Math.abs(shift.value) / 40 / 0.7 + 0.1);
const x_position = ref(props.to_x(value.value));
const label_y = computed(() => (props.compact ? props.y - 8 : props.y));

let dragging = false;
let start_pointer_x = 0;
let start_position = 0;
let latest_pointer_x = 0;
let frame = 0;

function startDrag(event: PointerEvent): void {
  if (event.button !== 0) return;
  event.preventDefault();
  (event.currentTarget as Element).setPointerCapture(event.pointerId);
  dragging = true;
  start_pointer_x = event.clientX;
  start_position = x_position.value;
}

function drag(event: PointerEvent): void {
  if (!dragging) return;
  latest_pointer_x = event.clientX;
  frame ||= requestAnimationFrame(update);
}

function update(): void {
  frame = 0;
  x_position.value = clamp_x(
    start_position + latest_pointer_x - start_pointer_x
  );
  workspace_store.nps.bestfit[props.np_index] = props.from_x(x_position.value);
}

function endDrag(): void {
  dragging = false;
}

onBeforeUnmount(() => cancelAnimationFrame(frame));
</script>

<template>
  <g @mouseenter="start_scroll" @mouseleave="stop_scroll">
    <!-- catches the hover over the whole label column -->
    <rect
      :x="-label_width"
      :y="y - row_height / 2"
      :width="label_width"
      :height="row_height"
      fill-opacity="0"
    />
    <text
      v-if="!scrolling"
      :y="label_y"
      x="0"
      text-anchor="end"
      dominant-baseline="middle"
    >
      <title>{{ np_name }}</title>
      {{ label }}
    </text>
    <template v-else>
      <clipPath :id="clip_id">
        <rect
          :x="-label_width + 2"
          :y="label_y - 12.5"
          :width="label_width - 4"
          height="25"
        />
      </clipPath>
      <g :clip-path="`url(#${clip_id})`">
        <text
          ref="scroll_text"
          :y="label_y"
          :x="-label_width + 4"
          text-anchor="start"
          dominant-baseline="middle"
          class="scrolling"
          :style="{
            '--shift': shift + 'px',
            animationDuration: scroll_duration + 's',
          }"
        >
          <title>{{ np_name }}</title>
          {{ np_name }}
        </text>
      </g>
    </template>
  </g>
  <text
    v-if="compact"
    x="0"
    :y="y + 9"
    text-anchor="end"
    dominant-baseline="middle"
    class="value compact"
  >
    {{ format(value, uncertainty) }}
  </text>
  <text v-else :x="value_x" :y="y" dominant-baseline="middle" class="value">
    {{ format(value, uncertainty) }}
  </text>
  <circle
    v-if="moved && fit_x >= x_min - 0.5 && fit_x <= x_max + 0.5"
    :cx="fit_x"
    :cy="y"
    r="5"
    fill="white"
    stroke="grey"
    stroke-width="1.5"
  >
    <title>best-fit result</title>
  </circle>
  <circle
    v-if="in_range"
    :cx="x_position"
    :cy="y"
    :style="{ fill: moved ? 'var(--q-primary)' : 'black' }"
    r="5"
  />
  <line
    :x1="clamp_x(to_x(value - uncertainty))"
    :x2="clamp_x(to_x(value + uncertainty))"
    :y1="y"
    :y2="y"
    stroke="black"
  />
  <rect
    v-if="in_range"
    :x="x_min"
    :y="y - row_height / 2"
    :height="row_height"
    :width="x_max - x_min"
    fill-opacity="0"
    stroke-opacity="0"
    stroke="black"
    @pointerdown="startDrag"
    @pointermove="drag"
    @pointerup="endDrag"
    @pointercancel="endDrag"
    class="nprect"
  />
</template>

<style scoped>
text.value {
  font-variant-numeric: tabular-nums;
}

text.value.compact {
  font-size: 0.85em;
  fill: #555;
}

/* scrolls the full name back and forth, pausing at both ends */
@keyframes np-label-scroll {
  0%,
  15% {
    transform: translateX(0);
  }
  85%,
  100% {
    transform: translateX(var(--shift));
  }
}

text.scrolling {
  animation: np-label-scroll linear infinite alternate;
}

rect.nprect {
  touch-action: none;
}

rect.nprect:hover {
  cursor: ew-resize;
}
</style>
