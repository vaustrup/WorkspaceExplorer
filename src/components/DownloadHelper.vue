<script setup lang="ts">
const props = defineProps<{
  svg_id: string;
}>();

// the chart is saved as it is shown at the moment of the click
function download(): void {
  const svg = document.getElementById('svg_' + props.svg_id);
  if (svg === null) {
    return;
  }
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = props.svg_id + '.svg';
  link.click();
  // after the browser has started the download
  setTimeout(() => URL.revokeObjectURL(url));
}
</script>

<template>
  <q-btn
    icon="download"
    title="Download as SVG"
    aria-label="Download as SVG"
    style="margin-left: 10px"
    @click="download"
  />
</template>
