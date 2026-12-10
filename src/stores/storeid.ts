import { defineStore } from 'pinia';
import { Notify } from 'quasar';
import { useWorkspaceStore } from 'src/stores/workspace';
import {
  describe_load_error,
  fetch_json,
  looks_like_patchset,
  looks_like_pyhf,
  patch_pyhf,
  read_json_file,
  validate_workspace,
} from 'src/core/loading';
import { usePatchStore } from 'src/stores/patches';
import type { IPyhfPatchset } from 'src/interfaces';

function notify_error(message: string): void {
  Notify.create({
    message,
    color: 'negative',
    icon: 'report_problem',
    position: 'top',
  });
}

// the patchset reduced to one patch, which is all that is sent to the backend
function single_patch(patchset: IPyhfPatchset, name: string): IPyhfPatchset {
  return {
    ...patchset,
    patches: patchset.patches.filter((p) => p.metadata.name === name),
  };
}

export const useStoreIDStore = defineStore('storeids', {
  state: () => ({
    ids: [] as number[],
    free_ids: [] as number[],
    checking: false as boolean,
  }),
  actions: {
    async load_workspace(
      name: string,
      read: () => Promise<unknown>
    ): Promise<void> {
      // the store is created right away, so that a placeholder is shown
      // while the workspace is read
      const id = this.add_store_with_id();
      const workspace_store = useWorkspaceStore(id)();
      try {
        const workspace = validate_workspace(await read());
        workspace_store.set_workspace(workspace, name);
      } catch (error) {
        console.log(error);
        notify_error(
          `Could not load workspace "${name}": ${describe_load_error(error)}.`
        );
        workspace_store.delete_workspace();
      }
    },
    // Patchsets among the files are applied to the pyhf workspace that is
    // selected with them; the user chooses the patches to apply.
    async load_workspaces_from_local_files(files: File[]): Promise<void> {
      // the text is kept for patches, see patch_pyhf
      const contents = await Promise.all(
        files.map(async (file) => {
          try {
            const { data, text } = await read_json_file(file);
            return { file, data, text };
          } catch (error) {
            notify_error(
              `Could not load "${file.name}": ${describe_load_error(error)}.`
            );
            return { file, data: undefined, text: '' };
          }
        })
      );
      const patchsets = contents.filter((f) => looks_like_patchset(f.data));
      const workspaces = contents.filter(
        (f) => f.data !== undefined && !looks_like_patchset(f.data)
      );
      if (patchsets.length > 0) {
        const pyhf = workspaces.filter((w) => looks_like_pyhf(w.data));
        if (pyhf.length === 1) {
          const background = pyhf[0];
          for (const { file, data } of patchsets) {
            this.ask_for_patches(
              background.file.name,
              background.data,
              background.text,
              file.name,
              data as IPyhfPatchset
            );
          }
          // the background is loaded only if it is chosen in the dialog
          workspaces.splice(workspaces.indexOf(background), 1);
        } else {
          notify_error(
            'To use a patchset, select it together with exactly one pyhf workspace, the one it belongs to (e.g. BkgOnly.json).'
          );
        }
      }
      await Promise.all(
        workspaces.map(({ file, data }) =>
          this.load_workspace(file.name, async () => data)
        )
      );
    },
    ask_for_patches(
      workspace_name: string,
      workspace: unknown,
      workspace_text: string,
      patchset_name: string,
      patchset: IPyhfPatchset
    ): void {
      usePatchStore().ask({
        heading: 'Choose patches',
        background_label: 'Workspace without patch (e.g. background only)',
        title: `${patchset_name} for ${workspace_name}${
          patchset.metadata.description ? ' (' + patchset.metadata.description + ')' : ''
        }`,
        labels: patchset.metadata.labels ?? [],
        patches: patchset.patches.map((p) => ({
          name: p.metadata.name,
          values: p.metadata.values ?? [],
        })),
        load: (names, background) => {
          if (background) {
            this.load_workspace(workspace_name, async () => workspace);
          }
          for (const name of names) {
            this.load_workspace(`${workspace_name} + ${name}`, () =>
              patch_pyhf(workspace_text, single_patch(patchset, name))
            );
          }
        },
      });
    },
    async load_workspace_from_url(url: string, name?: string): Promise<void> {
      await this.load_workspace(name ?? url, () => fetch_json(url));
    },
    remove_store_with_id(id: number): void {
      const index = this.ids.indexOf(id);
      if (index === -1) {
        console.log('Could not find ID to remove.');
        return;
      }
      this.ids.splice(index, 1);
      this.free_ids.push(id);
    },
    add_store_with_id(): number {
      let id = 0;
      if (this.ids.length === 0 && this.free_ids.length === 0) {
        id = 0;
      } else if (this.free_ids.length !== 0) {
        const id_or_undefined = this.free_ids.shift();
        if (id_or_undefined === undefined) {
          console.log(
            'Failed to get ID from available IDs, generating new one.'
          );
          id = Math.max(...this.ids) + 1;
        } else {
          id = id_or_undefined;
        }
      } else {
        id = Math.max(...this.ids) + 1;
      }
      this.ids.push(id);
      return id;
    },
  },
});
