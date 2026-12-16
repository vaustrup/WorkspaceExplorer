<script setup lang="ts">
import { ref } from 'vue';
import { Notify } from 'quasar';
import { export_chart, type ExportFormat } from 'src/utils/export';

const props = defineProps<{
  svg_id: string;
}>();

const formats: { format: ExportFormat; label: string }[] = [
  { format: 'svg', label: 'SVG' },
  { format: 'png', label: 'PNG' },
  { format: 'pdf', label: 'PDF' },
];

const saving = ref(false);

// the chart is saved as it is shown at the moment of the click
async function download(format: ExportFormat): Promise<void> {
  saving.value = true;
  try {
    await export_chart(props.svg_id, format);
  } catch (error) {
    console.log(error);
    Notify.create({
      message: `The chart could not be saved as ${format.toUpperCase()}.`,
      color: 'negative',
      icon: 'report_problem',
      position: 'top',
    });
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <q-btn
    icon="download"
    title="Download"
    aria-label="Download"
    :loading="saving"
    style="margin-left: 10px"
  >
    <q-menu auto-close>
      <q-list dense>
        <q-item
          v-for="option in formats"
          :key="option.format"
          clickable
          @click="download(option.format)"
        >
          <q-item-section>{{ option.label }}</q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </q-btn>
</template>
