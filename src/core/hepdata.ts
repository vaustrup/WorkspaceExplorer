import { useStoreIDStore } from 'src/stores/storeid';
import { usePatchStore } from 'src/stores/patches';
import type {
  IHEPdataResource,
  IPatchsetInfo,
  IResourceContents,
  IWorkspace,
} from 'src/interfaces';
import { Notify } from 'quasar';
import { backend_json } from 'src/core/backend';
import { describe_load_error } from 'src/core/loading';

function notify_error(message: string): void {
  Notify.create({
    message,
    color: 'negative',
    icon: 'report_problem',
    position: 'top',
  });
}

export function parse_inspire_id(input: string): string | undefined {
  const text = input.trim();
  const match = text.match(/^\d+$/) ?? text.match(/ins(\d+)/i);
  if (!match) {
    return undefined;
  }
  return match[1] ?? match[0];
}

export async function check_workspaces_on_HEPdata(
  hepdata_id: string
): Promise<IHEPdataResource[]> {
  const inspire_id = parse_inspire_id(hepdata_id);
  if (inspire_id === undefined) {
    notify_error(
      `"${hepdata_id}" is not an INSPIRE ID. Enter the number from the HEPData record URL, e.g. 2077557 for https://www.hepdata.net/record/ins2077557.`
    );
    return [];
  }
  const store_id_store = useStoreIDStore();
  store_id_store.checking = true;
  try {
    const answer = await backend_json(`/hepdata/record/${inspire_id}`);
    const resources = answer.resources as IHEPdataResource[];
    if (resources.length === 0) {
      notify_error(
        `The HEPData record for INSPIRE ID ${inspire_id} has no pyhf likelihoods (resources of type HistFactory).`
      );
    }
    return resources;
  } catch (error) {
    console.log(error);
    notify_error(
      `Could not read HEPData record ${inspire_id}: ${describe_load_error(error)}.`
    );
    return [];
  } finally {
    // reset in every case, otherwise the selection popup keeps showing the loading placeholder
    store_id_store.checking = false;
  }
}

function resource_workspace(
  resource: IHEPdataResource,
  path: string,
  patchset?: string,
  patch?: string
): () => Promise<IWorkspace> {
  const query = new URLSearchParams({ path });
  if (patchset !== undefined && patch !== undefined) {
    query.set('patchset', patchset);
    query.set('patch', patch);
  }
  return async () => {
    const answer = await backend_json(
      `/hepdata/resource/${resource.id}/workspace?${query}`
    );
    return answer.workspace as IWorkspace;
  };
}

function ask_for_patches(
  resource: IHEPdataResource,
  patchset: IPatchsetInfo
): void {
  const workspace = patchset.workspace;
  if (workspace === null) {
    notify_error(
      `The workspace that patchset "${patchset.path}" belongs to is not in ${resource.filename}.`
    );
    return;
  }
  const store_id_store = useStoreIDStore();
  // same name as for workspaces loaded directly from the resource
  const workspace_name = `${resource.filename}: ${workspace}`;
  usePatchStore().ask({
    heading: `Choose patches for ${workspace_name}`,
    background_label: 'Workspace without patch (e.g. background only)',
    title: patchset.description || patchset.path,
    labels: patchset.labels,
    patches: patchset.patches,
    load: (names, background) => {
      if (background) {
        store_id_store.load_workspace(
          workspace_name,
          resource_workspace(resource, workspace)
        );
      }
      for (const name of names) {
        store_id_store.load_workspace(
          `${workspace_name} + ${name}`,
          resource_workspace(resource, workspace, patchset.path, name)
        );
      }
    },
  });
}

export async function load_resource_from_HEPdata(
  resource: IHEPdataResource
): Promise<void> {
  let contents: IResourceContents;
  try {
    contents = (await backend_json(
      `/hepdata/resource/${resource.id}?` +
        new URLSearchParams({ filename: resource.filename })
    )) as unknown as IResourceContents;
  } catch (error) {
    console.log(error);
    notify_error(
      `Could not read "${resource.filename}" from HEPData: ${describe_load_error(error)}.`
    );
    return;
  }
  if (contents.workspaces.length === 0) {
    notify_error(
      contents.incomplete?.length
        ? `Incomplete workspace: "${resource.filename}"`
        : `"${resource.filename}" contains no workspaces.`
    );
    return;
  }
  const patched = new Set(contents.patchsets.map((p) => p.workspace));
  const single_file = contents.workspaces.length === 1 && contents.patchsets.length === 0;
  const store_id_store = useStoreIDStore();
  await Promise.all(
    contents.workspaces
      .filter((w) => !patched.has(w.path))
      .map((w) =>
        store_id_store.load_workspace(
          single_file ? resource.filename : `${resource.filename}: ${w.path}`,
          resource_workspace(resource, w.path)
        )
      )
  );
  for (const patchset of contents.patchsets) {
    ask_for_patches(resource, patchset);
  }
}

export async function load_resources_from_HEPdata(
  resources: IHEPdataResource[]
): Promise<void> {
  await Promise.all(resources.map(load_resource_from_HEPdata));
}

export async function choose_resources_from_HEPdata(
  hepdata_id: string
): Promise<void> {
  const resources = await check_workspaces_on_HEPdata(hepdata_id);
  if (resources.length <= 1) {
    await load_resources_from_HEPdata(resources);
    return;
  }
  usePatchStore().ask({
    heading: 'Choose workspaces',
    title: '',
    labels: [],
    patches: resources.map((r) => ({ name: r.filename, values: [] })),
    load: (names) =>
      load_resources_from_HEPdata(
        resources.filter((r) => names.includes(r.filename))
      ),
  });
}

export async function load_workspace_from_HEPdata_resource(
  resource_id: string
): Promise<void> {
  await load_resource_from_HEPdata({
    id: resource_id,
    filename: 'Resource ID: ' + resource_id,
  });
}
