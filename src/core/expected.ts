import type { IHistoSys, INormSys, IProcess } from 'src/interfaces';

// Expected yields of a sample for given parameter values, computed the same
// way as pyhf with its default settings, which the backend uses for the fit:
//   yield = (nominal + sum of histosys shifts) * product of all other factors
// with interpolation code4 for normsys and code4p for histosys.

// parameter values by name; parameters with one value per bin (staterror,
// shapesys, shapefactor) are named like pyhf names them: "name[bin]"
export type ParameterValues = { [name: string]: number };

function default_value(type: string): number {
  return type === 'normsys' || type === 'histosys' ? 0 : 1;
}

// coefficients of the code4 polynomial for |alpha| < 1 (pyhf's A_inverse for
// alpha0 = 1), which make the factor continuous up to the second derivative
const CODE4_MATRIX = [
  [15 / 16, -15 / 16, -7 / 16, -7 / 16, 1 / 16, -1 / 16],
  [3 / 2, 3 / 2, -9 / 16, 9 / 16, 1 / 16, 1 / 16],
  [-5 / 8, 5 / 8, 5 / 8, 5 / 8, -1 / 8, 1 / 8],
  [-3 / 2, -3 / 2, 7 / 8, -7 / 8, -1 / 8, -1 / 8],
  [3 / 16, -3 / 16, -3 / 16, -3 / 16, 1 / 16, -1 / 16],
  [1 / 2, 1 / 2, -5 / 16, 5 / 16, 1 / 16, 1 / 16],
];

function code4_coefficients(hi: number, lo: number): number[] {
  const log_hi = Math.log(hi);
  const log_lo = Math.log(lo);
  const b = [
    hi - 1,
    lo - 1,
    log_hi * hi,
    -log_lo * lo,
    log_hi ** 2 * hi,
    log_lo ** 2 * lo,
  ];
  return CODE4_MATRIX.map((row) =>
    row.reduce((sum, a, j) => sum + a * b[j], 0)
  );
}

export interface CompiledSample {
  nominal: number[];
  labels: string[];
  defaults: number[];
  histosys: {
    p: number;
    up: number[];
    down: number[];
    S: number[];
    A: number[];
  }[];
  normsys: { p: number; hi: number; lo: number; c: number[] }[];
  scalar: number[];
  per_bin: number[][];
}

export function compile_sample(sample: IProcess): CompiledSample {
  const compiled: CompiledSample = {
    nominal: sample.data,
    labels: [],
    defaults: [],
    histosys: [],
    normsys: [],
    scalar: [],
    per_bin: [],
  };
  const index = new Map<string, number>();
  function parameter(label: string, type: string): number {
    let p = index.get(label);
    if (p === undefined) {
      p = compiled.labels.length;
      index.set(label, p);
      compiled.labels.push(label);
      compiled.defaults.push(default_value(type));
    }
    return p;
  }
  for (const modifier of sample.modifiers) {
    switch (modifier.type) {
      case 'histosys': {
        const data = modifier.data as IHistoSys;
        const up = sample.data.map((y, bin) => data.hi_data[bin] - y);
        const down = sample.data.map((y, bin) => y - data.lo_data[bin]);
        compiled.histosys.push({
          p: parameter(modifier.name, 'histosys'),
          up,
          down,
          S: up.map((u, bin) => 0.5 * (u + down[bin])),
          A: up.map((u, bin) => 0.0625 * (u - down[bin])),
        });
        break;
      }
      case 'normsys': {
        const { hi, lo } = modifier.data as INormSys;
        compiled.normsys.push({
          p: parameter(modifier.name, 'normsys'),
          hi,
          lo,
          c: code4_coefficients(hi, lo),
        });
        break;
      }
      case 'normfactor':
      case 'lumi':
        compiled.scalar.push(parameter(modifier.name, modifier.type));
        break;
      case 'staterror':
      case 'shapesys':
      case 'shapefactor':
        compiled.per_bin.push(
          sample.data.map((_, bin) =>
            parameter(`${modifier.name}[${bin}]`, modifier.type)
          )
        );
        break;
      default:
        console.log('Unknown modifier type ' + modifier.type);
    }
  }
  return compiled;
}

export function evaluate_sample(
  compiled: CompiledSample,
  values: ArrayLike<number>
): number[] {
  const n = compiled.nominal.length;
  const yields = compiled.nominal.slice();
  for (const h of compiled.histosys) {
    const alpha = values[h.p];
    if (alpha === 0) {
      continue;
    }
    if (alpha > 1) {
      for (let bin = 0; bin < n; bin++) yields[bin] += alpha * h.up[bin];
    } else if (alpha < -1) {
      for (let bin = 0; bin < n; bin++) yields[bin] += alpha * h.down[bin];
    } else {
      const a2 = alpha * alpha;
      const poly = a2 * (a2 * (a2 * 3 - 10) + 15);
      for (let bin = 0; bin < n; bin++) {
        yields[bin] += alpha * h.S[bin] + poly * h.A[bin];
      }
    }
  }
  let factor = 1;
  for (const s of compiled.normsys) {
    const alpha = values[s.p];
    if (alpha >= 1) {
      factor *= s.hi ** alpha;
    } else if (alpha <= -1) {
      factor *= s.lo ** -alpha;
    } else if (alpha !== 0) {
      const c = s.c;
      factor *=
        1 +
        alpha *
          (c[0] +
            alpha *
              (c[1] +
                alpha *
                  (c[2] + alpha * (c[3] + alpha * (c[4] + alpha * c[5])))));
    }
  }
  for (const p of compiled.scalar) {
    factor *= values[p];
  }
  for (let bin = 0; bin < n; bin++) {
    let f = factor;
    for (const parameters of compiled.per_bin) {
      f *= values[parameters[bin]];
    }
    yields[bin] *= f;
  }
  return yields;
}

export function values_for(
  compiled: CompiledSample,
  values: ParameterValues
): number[] {
  return compiled.labels.map(
    (label, p) => values[label] ?? compiled.defaults[p]
  );
}

export function expected_yields(
  sample: IProcess,
  values: ParameterValues
): number[] {
  const compiled = compile_sample(sample);
  return evaluate_sample(compiled, values_for(compiled, values));
}
