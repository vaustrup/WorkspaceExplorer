<script setup lang="ts">
import { useWorkspaceStore } from 'src/stores/workspace';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { short_label } from 'src/utils/plots';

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
  isnothighlighted: boolean;
}>();

const workspace_store = useWorkspaceStore(props.id)();

const value = computed(() => workspace_store.nps.bestfit[props.np_index]);
const uncertainty = computed(
  () => workspace_store.nps.uncertainty[props.np_index]
);

// need to watch the value in case we want to reset it
watch(value, (new_value) => {
  x_position.value = props.to_x(new_value);
});

const in_range = computed(() => {
  const x = props.to_x(value.value);
  return x >= props.x_min - 0.5 && x <= props.x_max + 0.5;
});
function clamp_x(x: number): number {
  return Math.min(Math.max(x, props.x_min), props.x_max);
}

const np_name = workspace_store.nps.labels[props.np_index];

const is_cut = short_label(np_name) !== np_name;
const scrolling = ref(false);
const scroll_text = ref<SVGTextElement>();
const shift = ref(0);
const clip_id = `np-label-clip-${props.id}-${props.np_index}`;
async function start_scroll(): Promise<void> {
  if (!is_cut) {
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

let start_mouse_x = 0;
let start_position = 0;

function startDrag(event: MouseEvent): void {
  event.preventDefault();
  start_mouse_x = event.clientX;
  start_position = x_position.value;
  window.addEventListener('mousemove', drag);
  window.addEventListener('mouseup', endDrag);
}

function drag(event: MouseEvent): void {
  x_position.value = clamp_x(start_position + event.clientX - start_mouse_x);
  workspace_store.nps.bestfit[props.np_index] = props.from_x(x_position.value);
}

function endDrag(): void {
  window.removeEventListener('mousemove', drag);
  window.removeEventListener('mouseup', endDrag);
}

onBeforeUnmount(endDrag);
</script>

<template>
  <g @mouseenter="start_scroll" @mouseleave="stop_scroll">
    <!-- catches the hover over the whole label column -->
    <rect
      :x="-label_width"
      :y="y - 12.5"
      :width="label_width"
      height="25"
      fill-opacity="0"
    />
    <text
      v-if="!scrolling"
      :y="y"
      x="0"
      text-anchor="end"
      dominant-baseline="middle"
      :class="{ isnothighlighted: isnothighlighted }"
    >
      <title>{{ np_name }}</title>
      {{ short_label(np_name) }}
    </text>
    <template v-else>
      <clipPath :id="clip_id">
        <rect
          :x="-label_width + 2"
          :y="y - 12.5"
          :width="label_width - 4"
          height="25"
        />
      </clipPath>
      <g :clip-path="`url(#${clip_id})`">
        <text
          ref="scroll_text"
          :y="y"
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
    :x="value_x"
    :y="y"
    dominant-baseline="middle"
    class="value"
    :class="{ isnothighlighted: isnothighlighted }"
  >
    {{ format(value, uncertainty) }}
  </text>
  <circle
    v-if="in_range"
    :cx="x_position"
    :cy="y"
    fill="black"
    r="5"
    :class="{ isnothighlighted: isnothighlighted }"
  />
  <line
    :x1="clamp_x(to_x(value - uncertainty))"
    :x2="clamp_x(to_x(value + uncertainty))"
    :y1="y"
    :y2="y"
    stroke="black"
    :class="{ isnothighlighted: isnothighlighted }"
  />
  <rect
    v-if="in_range"
    :x="x_min"
    :y="y - 12.5"
    :height="25"
    :width="x_max - x_min"
    fill-opacity="0"
    stroke-opacity="0"
    stroke="black"
    @mousedown="startDrag"
    class="nprect"
  />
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

text.value {
  font-variant-numeric: tabular-nums;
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

rect.nprect:hover {
  cursor: ew-resize;
}
</style>
