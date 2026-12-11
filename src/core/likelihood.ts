import type { IParameter, IWorkspace } from 'src/interfaces';
import {
  expected_yields,
  value_of,
  type ParameterValues,
} from 'src/core/expected';

// -2 log L of a pyhf workspace for given parameter values, the same number
// that pyhf's model.logpdf gives (times -2) for the observed data:
// a Poisson term for every bin, plus a constraint term for every constrained
// parameter. Its absolute value has no meaning, only differences do.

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

export function minus_two_log_likelihood(
  workspace: IWorkspace,
  values: ParameterValues
): number {
  const config = new Map<string, IParameter>(
    workspace.measurements[0].config.parameters.map((p) => [p.name, p])
  );
  const observations = new Map<string, number[]>(
    workspace.observations.map((o) => [o.name, o.data])
  );
  let log_l = 0;

  // Gaussian constraints of parameters with one value (normsys, histosys,
  // lumi): auxiliary value and width, which the measurement may set
  const normal = new Map<
    string,
    { type: string; aux: number; sigma: number }
  >();
  function add_normal(name: string, type: string, aux: number): void {
    if (normal.has(name)) {
      return;
    }
    const parameter = config.get(name);
    normal.set(name, {
      type,
      aux: parameter?.auxdata?.[0] ?? aux,
      sigma: parameter?.sigmas?.[0] ?? 1,
    });
  }

  for (const channel of workspace.channels) {
    const data = observations.get(channel.name) ?? [];
    const n_bins = channel.samples[0]?.data.length ?? 0;

    // Poisson terms of the bins
    const total = new Array<number>(n_bins).fill(0);
    for (const sample of channel.samples) {
      expected_yields(sample, values).forEach((y, bin) => (total[bin] += y));
    }
    total.forEach((rate, bin) => {
      log_l += log_poisson(data[bin] ?? 0, rate);
    });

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
            add_normal(modifier.name, modifier.type, 0);
            break;
          case 'lumi':
            // the measurement has to give auxdata and sigmas for lumi
            add_normal(modifier.name, 'lumi', 1);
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
            // Poisson constraint with tau = (nominal / uncertainty)^2;
            // bins without yield or uncertainty are fixed and use tau = 1
            const errors = modifier.data as number[];
            sample.data.forEach((y, bin) => {
              const tau = y > 0 && errors[bin] > 0 ? (y / errors[bin]) ** 2 : 1;
              const gamma = value_of(values, modifier.name, 'shapesys', bin);
              log_l += log_poisson(tau, gamma * tau);
            });
            break;
          }
        }
      }
    }
    for (const [name, s] of staterrors) {
      const sigma = s.nominal.map((y, bin) =>
        y > 0 && s.error2[bin] > 0 ? Math.sqrt(s.error2[bin]) / y : 1
      );
      const parameter = config.get(name);
      sigma.forEach((width, bin) => {
        const gamma = value_of(values, name, 'staterror', bin);
        log_l += log_normal(
          parameter?.auxdata?.[bin] ?? 1,
          gamma,
          parameter?.sigmas?.[bin] ?? width
        );
      });
    }
  }

  for (const [name, { type, aux, sigma }] of normal) {
    log_l += log_normal(aux, value_of(values, name, type), sigma);
  }
  return -2 * log_l;
}
