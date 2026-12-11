import { defineStore } from 'pinia';
import { useWorkspaceStore } from './workspace';
import { expected_yields } from 'src/core/expected';
import {
  IChannelState,
  IProcess,
  IStackedChannel,
  IStackedChannelBinwise,
  IStackedProcess,
  IWorkspaceState,
} from 'src/interfaces';

export const useChannelStore = function (id: number, channel: string) {
  return defineStore('channel' + id + channel, {
    state: () =>
      ({
        name: '' as string,
        _title: '' as string,
        samples: {},
        observations: [] as number[],
        workspace_store: useWorkspaceStore(id)() as IWorkspaceState,
      } as IChannelState),
    getters: {
      title(): string {
        return this._title === '' ? this.name : this._title;
      },
      normfactor_names(): string[] {
        const factors: string[] = [];
        for (const sample of this.samples) {
          factors.push(
            ...sample.modifiers
              .filter((modifier) => modifier.type === 'normfactor')
              .map((modifier) => modifier.name)
              .filter((name) => !factors.includes(name))
          );
        }
        return factors;
      },
      modifier_names(): string[] {
        const names: string[] = [];
        for (const sample of this.samples) {
          names.push(
            ...sample.modifiers
              .filter((modifier) => !names.includes(modifier.name))
              .map((modifier) => modifier.name)
          );
        }
        return names;
      },
      modifier_types(): { [key: string]: { [key: string]: string } } {
        const types = {} as { [key: string]: { [key: string]: string } };
        for (const sample of this.samples) {
          const types_per_sample: { [key: string]: string } = {};
          for (const modifier_name of this.workspace_store.modifier_names) {
            types_per_sample[modifier_name] = 'none';
          }

          for (const modifier of sample.modifiers) {
            // we need to be careful with modifiers that are both normsys and histosys
            if (
              types_per_sample[modifier.name] === 'histosys' &&
              modifier.type === 'normsys'
            ) {
              types_per_sample[modifier.name] = 'normhisto';
              continue;
            }
            if (
              types_per_sample[modifier.name] === 'normsys' &&
              modifier.type === 'histosys'
            ) {
              types_per_sample[modifier.name] = 'normhisto';
              continue;
            }
            // else proceed as usual
            types_per_sample[modifier.name] = modifier.type;
          }
          types[sample.name] = types_per_sample;
        }
        return types;
      },
      modifier_yields(): {
        [key: string]: { [key: string]: { [key: string]: number[] } };
      } {
        const yields = {} as {
          [key: string]: { [key: string]: { [key: string]: number[] } };
        };
        for (const sample of this.samples) {
          const yields_per_sample = {} as {
            [key: string]: { [key: string]: number[] };
          };
          for (const modifier_name of this.workspace_store.modifier_names) {
            yields_per_sample[modifier_name] = {};
            const modifier_type =
              this.modifier_types[sample.name][modifier_name];
            // first check if the modifier is present
            // for this specific sample in this channel
            if (modifier_type === 'none') {
              yields_per_sample[modifier_name]['up'] = new Array(
                this.number_of_bins
              ).fill(0);
              yields_per_sample[modifier_name]['down'] = new Array(
                this.number_of_bins
              ).fill(0);
              continue;
            }
            const modifier = sample.modifiers.find(
              (m) => m.name === modifier_name
            );
            if (!modifier) {
              console.log(
                'Could not find modifier ' +
                  modifier_name +
                  ' for sample ' +
                  sample.name +
                  ' in channel ' +
                  this.name
              );
              continue;
            }
            // do normsys next
            if (modifier_type === 'normsys') {
              yields_per_sample[modifier_name]['up'] = sample.data.map(
                (x) =>
                  x * ((modifier.data as { hi: number; lo: number }).hi - 1)
              );
              yields_per_sample[modifier_name]['down'] = sample.data.map(
                (x) =>
                  x * ((modifier.data as { hi: number; lo: number }).lo - 1)
              );
              continue;
            }
            if (modifier_type === 'histosys') {
              yields_per_sample[modifier_name]['up'] = sample.data.map(
                (x, i) =>
                  (modifier.data as { hi_data: number[]; lo_data: number[] })
                    .hi_data[i] - x
              );
              yields_per_sample[modifier_name]['down'] = sample.data.map(
                (x, i) =>
                  x -
                  (modifier.data as { hi_data: number[]; lo_data: number[] })
                    .lo_data[i]
              );
              continue;
            }
            if (modifier_type === 'normhisto') {
              const second_modifier = sample.modifiers.filter(
                (m) => m.name === modifier_name
              )[1];
              const norm_modifier =
                second_modifier.type === 'normsys' ? second_modifier : modifier;
              const histo_modifier =
                second_modifier.type === 'histosys'
                  ? second_modifier
                  : modifier;
              yields_per_sample[modifier_name]['up'] = sample.data.map(
                (x, i) =>
                  (
                    histo_modifier.data as {
                      hi_data: number[];
                      lo_data: number[];
                    }
                  ).hi_data[i] - x
              );
              yields_per_sample[modifier_name]['down'] = sample.data.map(
                (x, i) =>
                  x -
                  (
                    histo_modifier.data as {
                      hi_data: number[];
                      lo_data: number[];
                    }
                  ).lo_data[i]
              );
              yields_per_sample[modifier_name]['up'] = yields_per_sample[
                modifier_name
              ]['up'].map(
                (x) =>
                  x *
                  ((norm_modifier.data as { hi: number; lo: number }).hi - 1)
              );
              yields_per_sample[modifier_name]['down'] = yields_per_sample[
                modifier_name
              ]['down'].map(
                (x) =>
                  x *
                  ((norm_modifier.data as { hi: number; lo: number }).lo - 1)
              );
              continue;
            }
            // for lumi, normfactors, staterrors do nothing for now
            yields_per_sample[modifier_name]['up'] = new Array(
              this.number_of_bins
            ).fill(0);
            yields_per_sample[modifier_name]['down'] = new Array(
              this.number_of_bins
            ).fill(0);
          }
          yields[sample.name] = yields_per_sample;
        }
        return yields;
      },
      expected_yields(): (postfit: boolean) => {
        [sample: string]: number[];
      } {
        // expected yields per sample and bin, before or after the fit
        return (postfit: boolean) => {
          const values = this.workspace_store.parameter_values(postfit);
          const yields: { [sample: string]: number[] } = {};
          for (const sample of this.samples) {
            // negative yields (possible for large pulls) would break the stack
            yields[sample.name] = expected_yields(sample, values).map((y) =>
              Math.max(0, y)
            );
          }
          return yields;
        };
      },
      yield_of_process(): (process_name: string, postfit: boolean) => number {
        // returns the overall yield of a given process
        return (process_name: string, postfit: boolean): number => {
          const yields = this.expected_yields(postfit)[process_name];
          if (!yields) {
            console.log('Could not find process ' + process_name);
            return 0;
          }
          return yields.reduce((pv, cv) => pv + cv, 0);
        };
      },
      stacked_data(): IStackedChannel {
        const channel = {} as IStackedChannel;
        channel.name = this.name;
        const processes = [] as IStackedProcess[];
        let previous_high = 0;
        for (const process_name of this.workspace_store.process_names) {
          const process = {} as IStackedProcess;
          process.name = process_name;
          const yields = this.yield_of_process(process_name, false);
          process.low = previous_high;
          process.high = previous_high + yields;
          processes.push(process);
          previous_high = process.high;
        }
        channel.processes = processes;
        return channel;
      },
      normalized_stacked_data(): IStackedChannel {
        // returns a stack of overall relative yields of the different processes in the different channels
        const normalized_stacked_data = this.stacked_data;
        const total_yield =
          this.stacked_data.processes[
            this.workspace_store.number_of_processes - 1
          ].high;
        for (const p of normalized_stacked_data.processes) {
          p.high = (p.high / total_yield) * 100;
          p.low = (p.low / total_yield) * 100;
        }
        return normalized_stacked_data;
      },
      stacked_data_per_bin(): IStackedChannelBinwise {
        return this.stack_per_bin(false);
      },
      stacked_data_per_bin_postfit(): IStackedChannelBinwise {
        return this.stack_per_bin(true);
      },
      stack_per_bin(): (postfit: boolean) => IStackedChannelBinwise {
        return (postfit: boolean) => {
          const yields = this.expected_yields(postfit);
          const channel = {} as IStackedChannelBinwise;
          channel.name = this.name;
          channel.data = this.observations;
          channel.content = [];
          for (let i_bin = 0; i_bin < this.number_of_bins; i_bin++) {
            const processes = [] as IStackedProcess[];
            let previous_high = 0;
            for (const process_name of this.workspace_store.process_names) {
              // a process that is not in this channel has zero yields
              const high = previous_high + (yields[process_name]?.[i_bin] ?? 0);
              processes.push({ name: process_name, low: previous_high, high });
              previous_high = high;
            }
            channel.content.push(processes);
          }
          return channel;
        };
      },
      number_of_bins(): number {
        return this.samples[0].data.length;
      },
    },
    actions: {
      cleanup(): void {
        this.name = '';
        this._title = '';
        this.observations = [];
        this.samples = {} as IProcess[];
      },
    },
  });
};
