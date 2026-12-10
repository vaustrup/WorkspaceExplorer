<template>
  <q-page
    class="column items-center justify-start"
    style="width: 100vw; padding: 1em"
  >
    <q-card flat bordered style="width: 100%">
      <q-card-section>
        <workspace-loader class="row" />
      </q-card-section>
      <q-separator inset></q-separator>
      <q-card-section>
        <workspace-list class="column" />
      </q-card-section>
    </q-card>

    <workspace-overview-list />
    <patch-selector />
  </q-page>
</template>

<script setup lang="ts">
import WorkspaceLoader from 'components/WorkspaceLoader.vue';
import WorkspaceList from 'components/WorkspaceList.vue';
import WorkspaceOverviewList from 'components/WorkspaceOverviewList.vue';
import PatchSelector from 'components/PatchSelector.vue';
import { useRoute } from 'vue-router';
import { choose_resources_from_HEPdata, load_workspace_from_HEPdata_resource } from 'src/core/hepdata';
import { onMounted } from 'vue';

const route = useRoute();

onMounted(async () => {
  const inspire_id = route.query.inspire_id ?? route.query.id;
  if (inspire_id) {
    await choose_resources_from_HEPdata(inspire_id as string);
  } else if (route.query.resource_id) {
    load_workspace_from_HEPdata_resource(route.query.resource_id as string);
  }
});
</script>
