<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { usePatchStore } from 'src/stores/patches';
import type { IPatchInfo } from 'src/interfaces';

// Lets the user choose entries of a list to load: patches (e.g. signal
// points) of a patchset, or the likelihood files of a HEPData record.
const patch_store = usePatchStore();
const request = computed(() => patch_store.requests[0]);

const selected = ref<IPatchInfo[]>([]);
const background = ref(false);
const filter = ref('');

watch(request, () => {
  selected.value = [];
  background.value = false;
  filter.value = '';
});

const columns = computed(() => [
  {
    name: 'name',
    label: 'Name',
    field: 'name',
    align: 'left' as const,
    sortable: true,
  },
  ...(request.value?.labels ?? []).map((label, index) => ({
    name: 'label_' + index,
    label,
    field: (row: IPatchInfo) => row.values[index],
    align: 'right' as const,
    sortable: true,
  })),
]);

const number_selected = computed(
  () => selected.value.length + (background.value ? 1 : 0)
);

function load(): void {
  patch_store.answer(
    selected.value.map((patch) => patch.name),
    background.value
  );
}

function cancel(): void {
  patch_store.answer([], false);
}
</script>

<template>
  <q-dialog :model-value="request !== undefined" persistent>
    <q-card v-if="request" style="width: 700px; max-width: 90vw">
      <q-card-section>
        <div class="row no-wrap items-start">
          <div class="text-h6 col">{{ request.heading }}</div>
          <div v-if="patch_store.total > 1" class="text-grey q-ml-md">
            {{ patch_store.position }}/{{ patch_store.total }}
          </div>
        </div>
        <div v-if="request.title" class="text-caption">{{ request.title }}</div>
      </q-card-section>
      <q-card-section class="q-pt-none">
        <q-checkbox
          v-if="request.background_label"
          v-model="background"
          :label="request.background_label"
        />
        <q-table
          flat
          dense
          :rows="request.patches"
          :columns="columns"
          row-key="name"
          selection="multiple"
          v-model:selected="selected"
          :filter="filter"
          :rows-per-page-options="[15, 50, 0]"
        >
          <template v-slot:top-right>
            <q-input dense debounce="300" v-model="filter" placeholder="Filter">
              <template v-slot:append>
                <q-icon name="search" />
              </template>
            </q-input>
          </template>
        </q-table>
      </q-card-section>
      <q-card-actions align="right">
        <q-btn flat label="Cancel" @click="cancel" />
        <q-btn
          color="primary"
          :label="'Load ' + number_selected + ' workspace(s)'"
          :disable="number_selected === 0"
          @click="load"
        />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>
