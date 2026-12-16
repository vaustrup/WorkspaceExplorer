<script setup lang="ts">
import { ref, computed } from 'vue';
import { useStoreIDStore } from 'src/stores/storeid';
import { Notify, QFile } from 'quasar';
import { choose_resources_from_HEPdata } from 'src/core/hepdata';

const storeid_store = useStoreIDStore();
const checking = computed(() => storeid_store.checking);

const hepdata_id = ref('');
const files = ref();
const button_is_disabled = computed(() => {
  return hepdata_id.value === '';
});

const file_input = ref<InstanceType<typeof QFile>>();

function on_rejected(): void {
  Notify.create({
    message: 'Only workspaces and patchsets in JSON format are allowed.',
    color: 'negative',
    icon: 'report_problem',
    position: 'top',
  });
}

function get_file(): void {
  file_input.value?.pickFiles();
}

async function on_click(): Promise<void> {
  const id = hepdata_id.value;
  hepdata_id.value = '';
  await choose_resources_from_HEPdata(id);
}

async function on_example_click(): Promise<void> {
  const url =
    'https://raw.githubusercontent.com/vaustrup/WorkspaceExplorer/main/tests/example_workspace.json';
  storeid_store.load_workspace_from_url(url, 'Example');
}
</script>

<template>
  <div id="workspaceloader">
    <!-- not sure how to style the qfile element like a button
            -> use an actual button instead to trigger invisible, zero-size qfile element -->
    <q-file
      multiple
      accept=".json"
      ref="file_input"
      @rejected="on_rejected"
      v-model="files"
      @update:model-value="
        storeid_store.load_workspaces_from_local_files(files)
      "
      style="visibility: hidden; width: 0; height: 0"
    >
    </q-file>
    <q-btn
      icon="cloud_upload"
      @click="get_file"
      label="Read local file"
    ></q-btn>
    <span style="margin: 1em">or</span>
    <div class="row">
      <q-input
        filled
        bottom-slots
        label="INSPIRE ID of HEPData record"
        type="text"
        v-model="hepdata_id"
        title="To load all available workspaces from a given HEPData record, enter the corresponding INSPIRE ID. The ID can be read from the URL as 'https://www.hepdata.net/record/ins<INSPIREID>'. You can also paste the whole URL."
        :input-style="{width:'220px'}"
        hide-bottom-space
      />
      <q-btn
        :disabled="button_is_disabled"
        :loading="checking"
        @click="on_click()"
        >Read from HEPdata
      </q-btn>
    </div>
    <span style="margin: 1em">or</span>
    <q-btn @click="on_example_click()"> Try an example </q-btn>
  </div>
</template>

<style>
#workspaceloader {
  padding: 2em;
  justify-content: center;
  align-items: center;
}

#workspaceloader .row {
  align-items: center;
  justify-content: center;
  gap: 0.5em 1em;
}

/* phones: one centred column */
@media (max-width: 599px) {
  #workspaceloader {
    flex-direction: column;
    padding: 1em 0;
  }

  #workspaceloader > span {
    margin: 0.5em !important;
  }
}
</style>
