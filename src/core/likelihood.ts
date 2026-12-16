import type { IParameter, IWorkspace } from 'src/interfaces';
import { expected_yields, type ParameterValues } from 'src/core/expected';

const LOG_SQRT_2PI = 0.5 * Math.log(2 * Math.PI);

// log of the gamma function (Lanczos approximation, g = 7)
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028,
  771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
];
function log_gamma(x: number): number {
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - log_gamma(1 - x);
  }
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) {
    a += LANCZOS[i] / (x + i);
  }
  return LOG_SQRT_2PI + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

// log of the (continuous) Poisson probability to observe n for mean rate
function log_poisson(n: number, rate: number): number {
  const n_log_rate = n === 0 ? 0 : n * Math.log(rate);
  return n_log_rate - rate - log_gamma(n + 1);
}

function log_normal(x: number, mean: number, sigma: number): number {
  const z = (x - mean) / sigma;
  return -0.5 * z * z - Math.log(sigma) - LOG_SQRT_2PI;
}

export type Constraint =
  // Gaussian around the auxiliary value aux (normsys, histosys, lumi, staterror)
  | { kind: 'normal'; aux: number; sigma: number; fixed: boolean }
  // Poisson with tau = (nominal / uncertainty)^2 (shapesys)
  | { kind: 'poisson'; tau: number; fixed: boolean };

export function constraints(workspace: IWorkspace): Map<string, Constraint> {
  const config = new Map<string, IParameter>(
    workspace.measurements[0].config.parameters.map((p) => [p.name, p])
  );
  const result = new Map<string, Constraint>();
  function add_normal(
    label: string,
    name: string,
    index: number,
    aux: number,
    sigma: number,
    fixed = false
  ): void {
    if (result.has(label)) {
      return;
    }
    const parameter = config.get(name);
    result.set(label, {
      kind: 'normal',
      aux: parameter?.auxdata?.[index] ?? aux,
      sigma: parameter?.sigmas?.[index] ?? sigma,
      fixed,
    });
  }

  for (const channel of workspace.channels) {
    const n_bins = channel.samples[0]?.data.length ?? 0;
    // staterror: one Gaussian per bin, with the relative uncertainty of all
    // samples in the channel that have the modifier
    const staterrors = new Map<
      string,
      { nominal: number[]; error2: number[] }
    >();
    for (const sample of channel.samples) {
      for (const modifier of sample.modifiers) {
        switch (modifier.type) {
          case 'normsys':
          case 'histosys':
            add_normal(modifier.name, modifier.name, 0, 0, 1);
            break;
          case 'lumi':
            // the measurement has to give auxdata and sigmas for lumi
            add_normal(modifier.name, modifier.name, 0, 1, 1);
            break;
          case 'staterror': {
            const s = staterrors.get(modifier.name) ?? {
              nominal: new Array<number>(n_bins).fill(0),
              error2: new Array<number>(n_bins).fill(0),
            };
            const errors = modifier.data as number[];
            sample.data.forEach((y, bin) => {
              s.nominal[bin] += y;
              s.error2[bin] += errors[bin] ** 2;
            });
            staterrors.set(modifier.name, s);
            break;
          }
          case 'shapesys': {
            // bins without yield or uncertainty are fixed and use tau = 1
            const errors = modifier.data as number[];
            sample.data.forEach((y, bin) => {
              const label = `${modifier.name}[${bin}]`;
              if (!result.has(label)) {
                const valid = y > 0 && errors[bin] > 0;
                const tau = valid ? (y / errors[bin]) ** 2 : 1;
                result.set(label, { kind: 'poisson', tau, fixed: !valid });
              }
            });
            break;
          }
        }
      }
    }
    for (const [name, s] of staterrors) {
      s.nominal.forEach((y, bin) => {
        const valid = y > 0 && s.error2[bin] > 0;
        const sigma = valid ? Math.sqrt(s.error2[bin]) / y : 1;
        add_normal(`${name}[${bin}]`, name, bin, 1, sigma, !valid);
      });
    }
  }
  return result;
}

export function pull_scale(constraint: Constraint | undefined): {
  centre: number;
  sigma: number;
} {
  if (constraint === undefined) {
    return { centre: 0, sigma: 1 };
  }
  if (constraint.kind === 'poisson') {
    return { centre: 1, sigma: 1 / Math.sqrt(constraint.tau) };
  }
  return { centre: constraint.aux, sigma: constraint.sigma };
}

// log L of the bins: a Poisson term for each, for the total expected yields
export function bins_log_likelihood(
  data: number[],
  totals: ArrayLike<number>
): number {
  let log_l = 0;
  for (let bin = 0; bin < totals.length; bin++) {
    log_l += log_poisson(data[bin] ?? 0, totals[bin]);
  }
  return log_l;
}

export function constraints_log_likelihood(
  constraint_list: Map<string, Constraint>,
  value: (label: string) => number | undefined
): number {
  let log_l = 0;
  for (const [label, constraint] of constraint_list) {
    if (constraint.kind === 'poisson') {
      const gamma = value(label) ?? 1;
      log_l += log_poisson(constraint.tau, gamma * constraint.tau);
    } else {
      log_l += log_normal(
        constraint.aux,
        value(label) ?? constraint.aux,
        constraint.sigma
      );
    }
  }
  return log_l;
}

export function minus_two_log_likelihood(
  workspace: IWorkspace,
  values: ParameterValues,
  constraint_list: Map<string, Constraint> = constraints(workspace)
): number {
  const observations = new Map<string, number[]>(
    workspace.observations.map((o) => [o.name, o.data])
  );
  let log_l = 0;
  for (const channel of workspace.channels) {
    const total = new Array<number>(channel.samples[0]?.data.length ?? 0).fill(
      0
    );
    for (const sample of channel.samples) {
      expected_yields(sample, values).forEach((y, bin) => (total[bin] += y));
    }
    log_l += bins_log_likelihood(observations.get(channel.name) ?? [], total);
  }
  log_l += constraints_log_likelihood(
    constraint_list,
    (label) => values[label]
  );
  return -2 * log_l;
}
