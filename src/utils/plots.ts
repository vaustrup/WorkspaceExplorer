export function linear_scale(
  input_min: number,
  input_max: number,
  target_min: number,
  target_max: number
): number {
  return (target_max - target_min) / (input_max - input_min) + target_min;
}

export function axis_path(
  x_offset: number,
  y_offset: number,
  range: number,
  tick_positions: number[],
  is_horizontal: boolean,
  is_left_or_bottom: boolean
): string {
  const tick_length = 5;
  let path =
    'M' + x_offset + ',' + y_offset + (is_horizontal ? 'H' : 'V') + range;
  for (const position of tick_positions) {
    path +=
      'M' +
      (x_offset + (is_horizontal ? position : 0)) +
      ',' +
      (y_offset + (is_horizontal ? 0 : position));
    path += is_horizontal
      ? 'V' + (y_offset + (is_left_or_bottom ? 1 : -1) * tick_length)
      : 'H' + (x_offset + (is_left_or_bottom ? -1 : 1) * tick_length);
  }
  return path;
}

export function round_to_n_digits(value: number, n: number): number {
  return Math.round(value * 10 ** n) / 10 ** n;
}

export function number_of_zeroes(x: number): number {
  return Math.floor(Math.log10(x));
}

export function format_with_uncertainty(
  value: number,
  uncertainty: number
): string {
  const decimals =
    uncertainty > 0
      ? Math.min(6, Math.max(2, 1 - Math.floor(Math.log10(uncertainty))))
      : 2;
  const fixed = (x: number) =>
    (Math.abs(x) < 0.5 * 10 ** -decimals ? 0 : x).toFixed(decimals);
  return `${fixed(value)} ± ${fixed(uncertainty)}`;
}

export const max_label_length = 20;

// shorter on narrow screens, where the plot needs the room
export const compact_label_length = 14;

export function short_label(
  label: string,
  max_length = max_label_length
): string {
  return label.length > max_length ? label.slice(0, max_length) + '…' : label;
}

let context: CanvasRenderingContext2D | null = null;
export function text_width(text: string): number {
  context ??= document.createElement('canvas').getContext('2d');
  if (!context) {
    return text.length * 9;
  }
  context.font = getComputedStyle(document.body).font;
  return context.measureText(text).width;
}

// narrow screens: the value is shown below the name, rows are higher, and
// the plot gets the width that is left
export const compact_row_height = 40;
const right_margin = 15;
export function compact_plot_width(
  total_width: number,
  label_width: number,
  label_offset: number
): number {
  return Math.max(100, total_width - label_width - label_offset - right_margin);
}

// compact: also wide enough for the value, which is shown below the name
export function label_column_width(
  labels: string[],
  compact = false,
  max_length = compact ? compact_label_length : max_label_length
): number {
  return Math.ceil(
    Math.max(
      compact ? 100 : 50,
      ...labels.map((label) => text_width(short_label(label, max_length)))
    ) + 12
  );
}
