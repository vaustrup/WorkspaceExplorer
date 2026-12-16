import { defineStore } from 'pinia';
import type { Raw } from 'vue';
import { Notify } from 'quasar';
import { useStoreIDStore } from 'src/stores/storeid';
import { useChannelStore } from 'src/stores/channel';
import {
  IFitResults,
  INormFactor,
  IParameter,
  ITaskResults,
  IWorkspace,
  IWorkspaceState,
  IChannel,
} from '../interfaces';
import { color_scheme } from '../utils/colors';
import { constraints, pull_scale } from 'src/core/likelihood';
import { build_model, type Model } from 'src/core/model';

export const useWorkspaceStore = function (id: number) {
  return defineStore('workspace' + id, {
    state: () =>
      ({
        workspace: {} as IWorkspace,
        name: '' as string,
        process_title_index: {} as { [key: string]: string },
        process_color_index: {} as { [key: string]: string },
        download_urls: {} as { [key: string]: string },
        loading: true as boolean,
        fitresults: {} as IFitResults,
        fitted: false as boolean,
        fitting: false as boolean,
        nps: {} as IFitResults,
        result_id: '',
        channels: [] as IChannel[],
      } as IWorkspaceState),
    getters: {
      process_names(): string[] {
        // sort processes by yield across all channels
        // we first need to convert the Object {name: yield} into an Array of [name, yield]
        // afterwards we can sort and push the sorted list of names to the store
        const yields_per_process = this.total_yield_per_process;
        const items: [string, number][] = Object.keys(yields_per_process).map(
          (key) => {
            return [key, yields_per_process[key]];
          }
        );
        items.sort((first, second) => {
          return second[1] - first[1];
        });
        const process_names: string[] = items.map((e) => {
          return e[0];
        });
        return process_names;
      },
      process_titles(state): { [key: string]: string } {
        const process_titles: { [key: string]: string } = {};
        for (const process_name of this.process_names) {
          process_titles[process_name] =
            process_name in state.process_title_index
              ? state.process_title_index[process_name]
              : process_name;
        }
        return process_titles;
      },
      total_yield_per_process(state): { [key: string]: number } {
        const process_yields: { [key: string]: number } = {};
        for (const c of state.channels) {
          for (const p of c.samples) {
            // set initial yields to zero if key does not exist yet
            process_yields[p.name] =
              (process_yields[p.name] || 0) + c.yield_of_process(p.name, false);
          }
        }
        return process_yields;
      },
      measurement_parameters(state): Map<string, IParameter> {
        // the measurement's parameter settings by name
        return new Map(
          state.workspace.measurements[0].config.parameters.map((p) => [
            p.name,
            p,
          ])
        );
      },
      normfactors(state) {
        const normfactor_names = [
          ...new Set<string>(state.channels.flatMap((c) => c.normfactor_names)),
        ];

        const factors = {} as { [key: string]: INormFactor };
        for (const normfactor_name of normfactor_names) {
          // parameters at their default settings may be left out of the measurement
          const parameter = this.measurement_parameters.get(normfactor_name);
          factors[normfactor_name] = {
            name: normfactor_name,
            fixed: parameter?.fixed ?? false,
            value: parameter?.inits?.[0] ?? 1.0,
          };
        }
        return factors;
      },
      model(state): Raw<Model> {
        return build_model(state.workspace, state.nps, state.fitresults);
      },
      parameters_changed(state): boolean {
        // whether any parameter was moved away from the fit result
        return (state.nps.bestfit ?? []).some(
          (value, index) => value !== state.fitresults.bestfit[index]
        );
      },
      constraints(state) {
        return constraints(state.workspace);
      },
      pull_scales(): { centre: number; sigma: number }[] {
        // nominal value and prefit width of every fitted parameter, so that
        // the pull plot shows (value - centre) / sigma
        return this.nps.labels.map((label) =>
          pull_scale(this.constraints.get(label))
        );
      },
      factor_names(state): Set<string> {
        // parameters without constraint, which are not shown as pulls
        const names = new Set<string>();
        for (const channel of state.workspace.channels) {
          for (const sample of channel.samples) {
            for (const modifier of sample.modifiers) {
              if (['normfactor', 'shapefactor'].includes(modifier.type)) {
                names.add(modifier.name);
              }
            }
          }
        }
        return names;
      },
      factor_indices(): number[] {
        // indices of normfactors and shapefactors (named "name[bin]") in the
        // fit results
        return this.nps.labels
          .map((label, index) => ({
            name: label.replace(/\[\d+\]$/, ''),
            index,
          }))
          .filter(({ name }) => this.factor_names.has(name))
          .map(({ index }) => index);
      },
      fixed_indices(state): Set<number> {
        // parameters that were not fitted
        const fixed_names = new Set(
          state.workspace.measurements[0].config.parameters
            .filter((p) => p.fixed)
            .map((p) => p.name)
        );
        const fixed = new Set<number>();
        this.nps.labels.forEach((label, index) => {
          if (
            fixed_names.has(label.replace(/\[\d+\]$/, '')) ||
            this.constraints.get(label)?.fixed
          ) {
            fixed.add(index);
          }
        });
        return fixed;
      },
      shown_factor_indices(): number[] {
        return this.factor_indices.filter(
          (index) => !this.fixed_indices.has(index)
        );
      },
      pull_indices(): number[] {
        const factors = new Set(this.factor_indices);
        return this.nps.labels
          .map((_, index) => index)
          .filter(
            (index) => !factors.has(index) && !this.fixed_indices.has(index)
          );
      },
      parameter_bounds() {
        return (label: string): [number, number] => {
          const match = label.match(/^(.*)\[(\d+)\]$/);
          const name = match ? match[1] : label;
          const index = match ? Number(match[2]) : 0;
          const bounds = this.measurement_parameters.get(name)?.bounds?.[index];
          return bounds?.length === 2 ? [bounds[0], bounds[1]] : [0, 10];
        };
      },
      likelihood_change(): number {
        // change of -2 log L from the fit result to the (dragged) parameters
        return (
          this.model.current_likelihood.value - this.model.best_likelihood.value
        );
      },
      colors(): { [key: string]: string } {
        const color_per_process: { [key: string]: string } = {};
        for (
          let process_index = 0;
          process_index < this.process_names.length;
          process_index++
        ) {
          const process_name = this.process_names[process_index];
          color_per_process[process_name] =
            process_name in this.process_color_index
              ? this.process_color_index[process_name]
              : color_scheme[process_index % color_scheme.length];
        }
        return color_per_process;
      },
      modifier_names(): string[] {
        return [
          ...new Set<string>(this.channels.flatMap((c) => c.modifier_names)),
        ];
      },
      number_of_processes(): number {
        return this.process_names.length;
      },
    },
    actions: {
      set_workspace(workspace: IWorkspace, name: string): void {
        this.workspace = workspace;
        this.name = name;
        const observations_by_name = new Map<string, number[]>(
          workspace.observations.map((o) => [o.name, o.data])
        );
        for (const channel of workspace.channels) {
          const channel_store = useChannelStore(id, channel.name)();
          channel_store.name = channel.name;
          channel_store.samples = channel.samples;
          const data = observations_by_name.get(channel.name);
          if (data === undefined) {
            console.log('No observation found for channel ' + channel.name);
          }
          channel_store.observations = data ?? [];
          this.channels.push(channel_store);
        }
        this.loading = false;
      },
      delete_workspace(): void {
        const storeid = useStoreIDStore();
        storeid.remove_store_with_id(id);
        this.workspace = {} as IWorkspace;
        this.name = '';
        this.loading = true;
        this.fitted = false;
        this.fitting = false;
        this.result_id = '';
        this.fitresults = {} as IFitResults;
        this.nps = {} as IFitResults;
        this.process_title_index = {} as { [key: string]: string };
        this.process_color_index = {} as { [key: string]: string };
        this.download_urls = {} as { [key: string]: string };
        for (const channel of this.channels) {
          channel.cleanup();
        }
        this.channels = [];
      },
      async get_fit_results(): Promise<void> {
        if (this.fitted) {
          this.nps.bestfit = [...this.fitresults.bestfit];
          return;
        }
        this.fitting = true;
        const url = import.meta.env.BACKEND_URL + '/api/v1/workspace';
        const postRequestOptions = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: this.workspace }),
        };
        const response = await fetch(url, postRequestOptions);
        const answer = await response.json().catch(() => ({}));
        if (!response.ok || answer.result_id === undefined) {
          Notify.create({
            message: `The workspace cannot be fitted: ${
              answer.error ?? 'the fit service did not accept it'
            }.`,
            color: 'negative',
            icon: 'report_problem',
            position: 'top',
          });
          this.fitting = false;
          return;
        }
        this.result_id = answer.result_id;
        const getRequestOptions = {
          method: 'GET',
        };
        await (async () => {
          const poll = () => {
            setTimeout(async () => {
              let response_data = {} as ITaskResults;
              await fetch(url + '/' + this.result_id, getRequestOptions)
                .then((response) => response.json())
                .then((data) => (response_data = data));
              if (response_data.ready) {
                const value = response_data.value as
                  | IFitResults
                  | { error?: string }
                  | null;
                if (
                  value === null ||
                  'error' in value ||
                  !response_data.successful
                ) {
                  Notify.create({
                    message: `The fit failed: ${
                      (value as { error?: string } | null)?.error ??
                      'unknown error'
                    }.`,
                    color: 'negative',
                    icon: 'report_problem',
                    position: 'top',
                  });
                } else {
                  this.fitresults = value;
                  this.nps.bestfit = [...this.fitresults.bestfit];
                  this.nps.uncertainty = [...this.fitresults.uncertainty];
                  this.nps.labels = [...this.fitresults.labels];
                  this.nps.correlations = [...this.fitresults.correlations];
                  this.fitted = true;
                }
                this.fitting = false;
              } else {
                return poll();
              }
            }, 10000);
          };
          return poll();
        })();
      },
      set_svg_url(svg_id: string): void {
        const svg = document.getElementById('svg_' + svg_id);
        if (svg === null) {
          this.download_urls[svg_id] = '';
          return;
        }
        const xml = new XMLSerializer().serializeToString(svg);
        const blob = new Blob([xml], { type: 'image/svg+xml' });
        const url = window.URL.createObjectURL(blob);
        this.download_urls[svg_id] = url;
      },
      update_all_svg_urls(): void {
        for (const svg_id in this.download_urls) {
          this.set_svg_url(svg_id);
        }
      },
    },
  });
};
