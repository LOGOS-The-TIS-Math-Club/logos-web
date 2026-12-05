export const TURN = Math.PI * 2;

export function railDimensions(width: number, height: number) {
  const compact = width < 430;
  return {
    width, height,
    camera: compact ? 450 : 760,
    centerY: height * .35,
    railY: height * (compact ? .215 : .235),
    band: compact ? 8 : 12,
    radiusX: width * .29,
    radiusZ: Math.min(width * .2, compact ? 65 : 105),
  };
}
export type Rail = ReturnType<typeof railDimensions>;

export function railPoint(rail: Rail, angle: number) {
  return [Math.sin(angle) * rail.radiusX, Math.cos(angle) * rail.radiusZ] as const;
}

export const railDrop = (depth: number) => depth * .34;

export function projectRailY(rail: Rail, y: number, depth: number) {
  const { camera, centerY } = rail;
  return centerY + (y + railDrop(depth) - centerY) * camera / (camera - depth);
}

export function centerRail(rail: Rail, center: number, hangingHeight: number) {
  const far = -rail.radiusZ;
  const near = rail.radiusZ;
  const top = projectRailY(rail, rail.railY - rail.band, far);
  const bottom = projectRailY(rail, rail.railY + hangingHeight, near);
  const gain = (rail.camera / (rail.camera - far) + rail.camera / (rail.camera - near)) / 2;
  return { ...rail, railY: rail.railY + (center - (top + bottom) / 2) / gain };
}

type Mark = { x: number; y: number; z: number; glyph: string };

export function drawRail(context: CanvasRenderingContext2D, rail: Rail, angle: number, photoCount: number) {
  const { width, height, railY, camera, band } = rail;
  context.clearRect(0, 0, width, height);
  const marks: Mark[] = [];
  const count = Math.max(36, Math.round(width / 8));
  for (let index = 0; index < count; index++) {
    const phase = angle + index * TURN / count;
    const [x, z] = railPoint(rail, phase);
    marks.push({ x, z, y: railY, glyph: index % 5 ? '=' : '+' });
    marks.push({ x, z, y: railY - band, glyph: index % 5 ? '-' : '+' });
    if (index % 5 === 0) marks.push({ x, z, y: railY - band / 2, glyph: ':' });
  }

  for (let frame = 0; frame < photoCount; frame++) {
    const [x, z] = railPoint(rail, angle + frame * TURN / photoCount);
    for (let step = 1; step < 10; step++) {
      marks.push({ x: x * step / 10, z: z * step / 10, y: railY - band / 2, glyph: '·' });
    }
  }

  const glyphSize = width < 430 ? 9 : 13;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `${glyphSize}px "JetBrains Mono", monospace`;
  for (const mark of marks.sort((a, b) => a.z - b.z)) {
    const scale = camera / (camera - mark.z);
    const depth = (1 + mark.z / rail.radiusZ) / 2;
    context.fillStyle = `rgba(227,207,164,${.3 + .58 * depth})`;
    context.fillText(mark.glyph, width / 2 + mark.x * scale, projectRailY(rail, mark.y, mark.z));
  }
}
