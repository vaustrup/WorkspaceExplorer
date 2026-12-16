// Saving charts as SVG, PNG or PDF, as they are shown at the moment.
//
// The saved SVG has no access to the page's style sheets and fonts, so the
// styles that come from them (fonts, greyed-out highlighting, colours from
// CSS variables, ...) are written into the copy that is saved.
import roboto_url from '@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf?url';

export type ExportFormat = 'svg' | 'png' | 'pdf';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FONT_FAMILY = 'Roboto, Helvetica, Arial, sans-serif';
// the full Roboto (the page's has no Greek letters), for PNGs and PDFs
const EXPORT_FONT = 'RobotoExport';
// PNGs at three times the size shown, sharp enough for slides and print
const PNG_SCALE = 3;
// properties that the app's style sheets set on elements of the charts
const STYLED = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-opacity',
  'opacity',
  'font-size',
  'font-weight',
  'font-variant-numeric',
];
const COMBINING_HAT = String.fromCharCode(0x302);

function save(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // after the browser has started the download
  setTimeout(() => URL.revokeObjectURL(url));
}

function size(svg: SVGSVGElement): { width: number; height: number } {
  return { width: svg.width.baseVal.value, height: svg.height.baseVal.value };
}

let font_data: Promise<ArrayBuffer> | undefined;
function export_font(): Promise<ArrayBuffer> {
  font_data ??= fetch(roboto_url).then((response) => response.arrayBuffer());
  return font_data;
}

function to_base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// a copy of the chart that looks the same without the page around it
function standalone_copy(
  svg: SVGSVGElement,
  font_family: string
): SVGSVGElement {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('xmlns', SVG_NS);
  copy.style.fontFamily = font_family;
  copy.style.fontSize = getComputedStyle(svg).fontSize;
  const originals = svg.querySelectorAll<SVGElement>('*');
  const copies = copy.querySelectorAll<SVGElement>('*');
  originals.forEach((original, index) => {
    if (
      !original.hasAttribute('class') &&
      !original.hasAttribute('style') &&
      original.tagName !== 'text'
    ) {
      return;
    }
    const computed = getComputedStyle(original);
    for (const property of STYLED) {
      copies[index].style.setProperty(
        property,
        computed.getPropertyValue(property)
      );
    }
    copies[index].removeAttribute('class');
  });
  return copy;
}

// the text nodes that are drawn (not the <title> shown on hover)
function text_nodes(element: Element): Text[] {
  const nodes: Text[] = [];
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      nodes.push(child as Text);
    } else if (child instanceof Element && child.tagName !== 'title') {
      nodes.push(...text_nodes(child));
    }
  }
  return nodes;
}

// the characters as SVG addresses them: white space collapsed, ends trimmed
function rendered_text(element: SVGTextElement): string {
  return text_nodes(element)
    .map((node) => node.textContent)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

// svg2pdf ignores dominant-baseline (e.g. "middle", used for most labels), so
// each such text is moved by the shift the browser gives it instead (measured
// with and without it). The copy has to be in the page, in the font of the PDF.
function fix_baselines(copy: SVGSVGElement): void {
  for (const text of copy.querySelectorAll<SVGTextElement>(
    'text[dominant-baseline]'
  )) {
    const y = (text.getAttribute('y') ?? '0').trim();
    if (text.getNumberOfChars() === 0 || !/^-?[\d.]+$/.test(y)) {
      continue;
    }
    const shifted = text.getExtentOfChar(0).y;
    const baseline = text.getAttribute('dominant-baseline') ?? '';
    text.removeAttribute('dominant-baseline');
    const unshifted = text.getExtentOfChar(0).y;
    if (Number.isFinite(shifted - unshifted)) {
      text.setAttribute('y', String(Number(y) + shifted - unshifted));
    } else {
      text.setAttribute('dominant-baseline', baseline);
    }
  }
}

// PDF fonts cannot place combining characters, so a hat over a letter (as in
// Θ̂) is drawn as a line instead. The copy has to be in the page, in the font
// of the PDF, so that the letters are measured where the PDF puts them.
function draw_hats(copy: SVGSVGElement): void {
  for (const text of copy.querySelectorAll<SVGTextElement>('text')) {
    const characters = rendered_text(text);
    if (!characters.includes(COMBINING_HAT)) {
      continue;
    }
    if (characters.length === text.getNumberOfChars()) {
      const colour = getComputedStyle(text).fill;
      for (let i = 1; i < characters.length; i++) {
        if (characters[i] !== COMBINING_HAT) {
          continue;
        }
        const box = text.getExtentOfChar(i - 1);
        const centre = box.x + box.width / 2;
        const half_width = 0.3 * box.width;
        const top = box.y + 0.02 * box.height;
        const bottom = top + 0.1 * box.height;
        const hat = document.createElementNS(SVG_NS, 'path');
        hat.setAttribute(
          'd',
          `M${centre - half_width},${bottom}L${centre},${top}` +
            `L${centre + half_width},${bottom}`
        );
        hat.setAttribute('fill', 'none');
        hat.setAttribute('stroke', colour);
        hat.setAttribute('stroke-width', '1');
        const transform = text.getAttribute('transform');
        if (transform) {
          hat.setAttribute('transform', transform);
        }
        text.after(hat);
      }
    }
    for (const node of text_nodes(text)) {
      node.textContent = (node.textContent ?? '').replaceAll(COMBINING_HAT, '');
    }
  }
}

function as_svg(svg: SVGSVGElement): Blob {
  const xml = new XMLSerializer().serializeToString(
    standalone_copy(svg, FONT_FAMILY)
  );
  return new Blob([xml], { type: 'image/svg+xml' });
}

async function as_png(svg: SVGSVGElement): Promise<Blob> {
  const { width, height } = size(svg);
  // an SVG drawn as an image cannot use the page's fonts, so it carries its own
  const copy = standalone_copy(svg, `${EXPORT_FONT}, ${FONT_FAMILY}`);
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent =
    `@font-face { font-family: ${EXPORT_FONT}; ` +
    `src: url(data:font/ttf;base64,${to_base64(await export_font())}); }`;
  copy.prepend(style);
  const xml = new XMLSerializer().serializeToString(copy);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * PNG_SCALE);
    canvas.height = Math.ceil(height * PNG_SCALE);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('no canvas');
    }
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('no PNG'))),
        'image/png'
      )
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

// vector PDF; the libraries are only loaded when needed
async function as_pdf(svg: SVGSVGElement): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }, font] = await Promise.all([
    import('jspdf'),
    import('svg2pdf.js'),
    export_font(),
  ]);
  // the same font in the page (to measure) and in the PDF; with the standard
  // PDF fonts, Greek letters (Θ, Δ, σ) would be lost
  const face = new FontFace(EXPORT_FONT, font.slice(0));
  document.fonts.add(await face.load());
  const { width, height } = size(svg);
  const pdf = new jsPDF({
    orientation: width > height ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [width, height],
  });
  pdf.addFileToVFS(`${EXPORT_FONT}.ttf`, to_base64(font));
  pdf.addFont(`${EXPORT_FONT}.ttf`, EXPORT_FONT, 'normal');
  pdf.addFont(`${EXPORT_FONT}.ttf`, EXPORT_FONT, 'bold');
  const copy = standalone_copy(svg, EXPORT_FONT);
  // svg2pdf reads the copy's styles, so it has to be in the page meanwhile
  copy.style.position = 'absolute';
  copy.style.left = '-100000px';
  copy.style.top = '0';
  document.body.appendChild(copy);
  try {
    draw_hats(copy);
    fix_baselines(copy);
    await svg2pdf(copy, pdf, { x: 0, y: 0, width, height });
  } finally {
    copy.remove();
    document.fonts.delete(face);
  }
  return pdf.output('blob');
}

export async function export_chart(
  svg_id: string,
  format: ExportFormat
): Promise<void> {
  const svg = document.getElementById('svg_' + svg_id);
  if (!(svg instanceof SVGSVGElement)) {
    return;
  }
  const blob =
    format === 'svg'
      ? as_svg(svg)
      : format === 'png'
      ? await as_png(svg)
      : await as_pdf(svg);
  save(blob, `${svg_id}.${format}`);
}
