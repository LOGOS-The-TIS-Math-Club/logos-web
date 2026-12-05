import { CIRCLE_RADIUS, LOGOMARK_CIRCLES } from "./brand/mark-geometry.ts";

type Glyph = { x: number; y: number; char: string };
const ink = ".:+*#@";

function rasterGlyphs(source: CanvasImageSource, x: number, y: number, width: number, height: number, cell: number, photo = false) {
  const columns = Math.max(1, Math.round(width / cell));
  const rows = Math.max(1, Math.round(height / cell));
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  try {
    ctx.drawImage(source, 0, 0, columns, rows);
    const pixels = ctx.getImageData(0, 0, columns, rows).data;
    const points: Glyph[] = [];
    for (let i = 0; i < columns * rows; i++) {
      const r = pixels[i * 4], g = pixels[i * 4 + 1], b = pixels[i * 4 + 2], alpha = pixels[i * 4 + 3];
      if (alpha < 12) continue;
      const tone = photo ? (r * .21 + g * .72 + b * .07) / 255 : Math.min(1, alpha / 100);
      if (photo && tone < .14) continue;
      points.push({
        x: x + (i % columns + .5) * width / columns,
        y: y + (Math.floor(i / columns) + .5) * height / rows,
        char: ink[Math.min(ink.length - 1, Math.floor(tone * ink.length))],
      });
    }
    return points;
  } catch {
    return [];
  }
}

export function galleryGlyphs(stage: HTMLElement): Glyph[] {
  const box = stage.getBoundingClientRect();
  const rail = stage.querySelector<HTMLCanvasElement>(".gallery-rail");
  const points = rail ? rasterGlyphs(rail, 0, 0, box.width, box.height, 7) : [];
  const frames = Array.from(stage.querySelectorAll<HTMLElement>(".gallery-frame"));
  const front = frames.sort((a, b) =>
    new DOMMatrix(getComputedStyle(b).transform).m43 - new DOMMatrix(getComputedStyle(a).transform).m43
  )[0];
  const image = front?.querySelector("img");
  if (image?.naturalWidth) {
    const rect = image.getBoundingClientRect();
    const columns = rect.width < 160 ? 9 : 12;
    points.push(...rasterGlyphs(image, rect.x - box.x, rect.y - box.y, rect.width, rect.height, rect.width / columns, true));
  }
  for (const node of stage.querySelectorAll<HTMLElement>(".hanging-anchor,.hanging-link-pair span,.hanging-clasp,.hanging-rail span,.hanging-upright span")) {
    const rect = node.getBoundingClientRect();
    if (!rect.width || getComputedStyle(node).visibility === "hidden") continue;
    points.push({ x: rect.x + rect.width / 2 - box.x, y: rect.y + rect.height / 2 - box.y, char: node.textContent?.trim() || "+" });
  }
  return points;
}

export function logoGlyphs(stage: HTMLElement, sampleCurrent = false): Glyph[] {
  const { width, height } = stage.getBoundingClientRect();
  const live = stage.querySelector<HTMLCanvasElement>(".gallery-logo .ascii-canvas-front");
  if (sampleCurrent && live) {
    const sample = rasterGlyphs(live, 0, 0, width, height, 7);
    if (sample.length) return sample;
  }
  const scale = Math.min(width, height) * .86 / 300;
  return LOGOMARK_CIRCLES.flatMap(([x, y]) => Array.from({ length: 54 }, (_, index) => {
    const phase = index * Math.PI * 2 / 54;
    return {
      x: width / 2 + (x + Math.cos(phase) * CIRCLE_RADIUS) * scale,
      y: height / 2 + (y + Math.sin(phase) * CIRCLE_RADIUS) * scale,
      char: index % 3 ? "+" : "*",
    };
  }));
}

export function makeMorph(from: Glyph[], to: Glyph[], width: number, height: number) {
  const phase = ({ x, y }: Glyph) => Math.atan2(y - height / 2, x - width / 2);
  const order = (a: Glyph, b: Glyph) => phase(a) - phase(b);
  const source = [...from].sort(order);
  const target = [...to].sort(order);
  if (!source.length || !target.length) return [];
  const count = Math.min(650, Math.max(source.length, target.length));
  return Array.from({ length: count }, (_, index) => ({
    from: source[Math.floor(index / count * source.length)],
    to: target[Math.floor(index / count * target.length)],
    bend: Math.sin(index * 2.4) * Math.min(width * .075, 42),
  }));
}

export function drawMorph(context: CanvasRenderingContext2D, points: ReturnType<typeof makeMorph>, progress: number, width: number, height: number, toLogo: boolean) {
  context.clearRect(0, 0, width, height);
  const t = progress * progress * (3 - 2 * progress);
  const arc = Math.sin(t * Math.PI);
  const opacity = Math.min(1, progress * 8, (1 - progress) * 8);
  const violet = toLogo ? t : 1 - t;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = `${width < 400 ? 9 : 12}px "JetBrains Mono", monospace`;
  context.fillStyle = `rgb(227 ${Math.round(207 - violet * 20)} ${Math.round(164 + violet * 85)} / ${opacity * .84})`;
  for (const point of points) {
    const x = point.from.x + (point.to.x - point.from.x) * t + point.bend * arc;
    const y = point.from.y + (point.to.y - point.from.y) * t - Math.abs(point.bend) * arc * .8;
    context.fillText(t < .48 ? point.from.char : point.to.char, x, y);
  }
}
