import { computed, markRaw, type ComputedRef, type Raw } from 'vue';
import type { IFitResults, IWorkspace } from 'src/interfaces';
import {
  compile_sample,
  evaluate_sample,
  values_for,
  type ParameterValues,
} from 'src/core/expected';
import {
  bins_log_likelihood,
  constraints,
  constraints_log_likelihood,
} from 'src/core/likelihood';


export interface SampleModel {
  name: string;
  // yields per bin; the "shown" ones are not negative, for stacking
  prefit_shown: ComputedRef<number[]>;
  current: ComputedRef<number[]>;
  current_shown: ComputedRef<number[]>;
  best: ComputedRef<number[]>;
}

export interface ChannelModel {
  samples: SampleModel[];
  // total yields per bin at the fit result, as shown
  best_shown_total: ComputedRef<number[]>;
}

export interface Model {
  channels: Map<string, ChannelModel>;
  // -2 log L for the current parameters and at the fit result
  current_likelihood: ComputedRef<number>;
  best_likelihood: ComputedRef<number>;
}

function prefit_values(workspace: IWorkspace): ParameterValues {
  const values: ParameterValues = {};
  for (const parameter of workspace.measurements[0].config.parameters) {
    const inits = parameter.inits ?? [];
    inits.forEach((value, index) => {
      values[`${parameter.name}[${index}]`] = value;
    });
    if (inits.length === 1) {
      values[parameter.name] = inits[0];
    }
  }
  return values;
}

function add(totals: number[][], bins: number): number[] {
  const sum = new Array<number>(bins).fill(0);
  for (const yields of totals) {
    for (let bin = 0; bin < bins; bin++) sum[bin] += yields[bin];
  }
  return sum;
}

const not_negative = (yields: number[]) => yields.map((y) => Math.max(0, y));

// nps holds the current (dragged) values, fitresults the fit result; both
// are reactive and may be empty before a fit
export function build_model(
  workspace: IWorkspace,
  nps: IFitResults,
  fitresults: IFitResults
): Raw<Model> {
  const label_index = new Map<string, number>(
    (nps.labels ?? []).map((label, index) => [label, index])
  );
  const initial = prefit_values(workspace);
  const constraint_list = constraints(workspace);
  const observations = new Map<string, number[]>(
    workspace.observations.map((o) => [o.name, o.data])
  );

  const channels = new Map<string, ChannelModel>();
  for (const channel of workspace.channels) {
    const bins = channel.samples[0]?.data.length ?? 0;
    const samples = channel.samples.map((sample) => {
      const compiled = compile_sample(sample);
      const indices = compiled.labels.map((label) => label_index.get(label));
      // reads only this sample's parameters, so that only they are tracked
      const values = (fitted: number[] | undefined) =>
        indices.map((index, p) =>
          index === undefined || fitted === undefined
            ? compiled.defaults[p]
            : fitted[index]
        );
      const prefit = evaluate_sample(compiled, values_for(compiled, initial));
      const current = computed(() =>
        evaluate_sample(compiled, values(nps.bestfit))
      );
      return {
        name: sample.name,
        prefit_shown: computed(() => not_negative(prefit)),
        current,
        current_shown: computed(() => not_negative(current.value)),
        best: computed(() =>
          evaluate_sample(compiled, values(fitresults.bestfit))
        ),
      };
    });
    channels.set(channel.name, {
      samples,
      best_shown_total: computed(() =>
        add(
          samples.map((s) => not_negative(s.best.value)),
          bins
        )
      ),
    });
  }

  function likelihood(
    yields: (s: SampleModel) => number[],
    fitted: () => number[] | undefined
  ): number {
    let log_l = 0;
    for (const [name, channel] of channels) {
      const bins = channel.samples[0]?.current.value.length ?? 0;
      log_l += bins_log_likelihood(
        observations.get(name) ?? [],
        add(channel.samples.map(yields), bins)
      );
    }
    log_l += constraints_log_likelihood(constraint_list, (label) => {
      const index = label_index.get(label);
      return index === undefined ? undefined : fitted()?.[index];
    });
    return -2 * log_l;
  }

  return markRaw({
    channels,
    current_likelihood: computed(() =>
      likelihood(
        (s) => s.current.value,
        () => nps.bestfit
      )
    ),
    best_likelihood: computed(() =>
      likelihood(
        (s) => s.best.value,
        () => fitresults.bestfit
      )
    ),
  });
}
