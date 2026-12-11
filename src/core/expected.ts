import type { IHistoSys, INormSys, IProcess } from 'src/interfaces';

export type ParameterValues = { [name: string]: number };

function default_value(type: string): number {
  return type === 'normsys' || type === 'histosys' ? 0 : 1;
}

export function value_of(
  values: ParameterValues,
  name: string,
  type: string,
  bin?: number
): number {
  const key = bin === undefined ? name : `${name}[${bin}]`;
  return values[key] ?? default_value(type);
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

// pyhf interpolation code4 for normsys: exponential for |alpha| >= 1,
// a polynomial of degree 6 in between
export function normsys_factor(data: INormSys, alpha: number): number {
  if (alpha >= 1) {
    return data.hi ** alpha;
  }
  if (alpha <= -1) {
    return data.lo ** -alpha;
  }
  const log_hi = Math.log(data.hi);
  const log_lo = Math.log(data.lo);
  const b = [
    data.hi - 1,
    data.lo - 1,
    log_hi * data.hi,
    -log_lo * data.lo,
    log_hi ** 2 * data.hi,
    log_lo ** 2 * data.lo,
  ];
  let factor = 1;
  CODE4_MATRIX.forEach((row, i) => {
    const coefficient = row.reduce((sum, a, j) => sum + a * b[j], 0);
    factor += coefficient * alpha ** (i + 1);
  });
  return factor;
}

// pyhf interpolation code4p for histosys: linear for |alpha| > 1,
// a polynomial of degree 6 in between
export function histosys_shift(
  data: IHistoSys,
  nominal: number,
  bin: number,
  alpha: number
): number {
  const up = data.hi_data[bin] - nominal;
  const down = nominal - data.lo_data[bin];
  if (alpha > 1) {
    return alpha * up;
  }
  if (alpha < -1) {
    return alpha * down;
  }
  const a2 = alpha ** 2;
  const S = 0.5 * (up + down);
  const A = 0.0625 * (up - down);
  return alpha * S + a2 * (a2 * (a2 * 3 - 10) + 15) * A;
}

export function expected_yields(
  sample: IProcess,
  values: ParameterValues
): number[] {
  return sample.data.map((nominal, bin) => {
    let shift = 0;
    let factor = 1;
    for (const modifier of sample.modifiers) {
      const name = modifier.name;
      switch (modifier.type) {
        case 'histosys':
          shift += histosys_shift(
            modifier.data as IHistoSys,
            nominal,
            bin,
            value_of(values, name, 'histosys')
          );
          break;
        case 'normsys':
          factor *= normsys_factor(
            modifier.data as INormSys,
            value_of(values, name, 'normsys')
          );
          break;
        case 'normfactor':
        case 'lumi':
          factor *= value_of(values, name, modifier.type);
          break;
        case 'staterror':
        case 'shapesys':
        case 'shapefactor':
          factor *= value_of(values, name, modifier.type, bin);
          break;
        default:
          console.log('Unknown modifier type ' + modifier.type);
      }
    }
    return (nominal + shift) * factor;
  });
}
