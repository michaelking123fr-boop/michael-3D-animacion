/**
 * Vector HD Typography Engine for 1080x1920 Canvas 2D.
 * Uses crisp geometric sans fonts ('Montserrat', 'Rajdhani') with full Spanish support
 * (Á É Í Ó Ú Ü Ñ ¿ ¡) and tabular numerals. Zero pixelation.
 */

export type HdFontRole = 'display' | 'hud' | 'sticker';

export interface HdTextOptions {
  size: number;
  role?: HdFontRole;
  weight?: 600 | 700 | 800;
  italic?: boolean;
  color?: string;
  strokeColor?: string;
  strokeWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

export function buildHdFontString(opts: {
  size: number;
  role?: HdFontRole;
  weight?: 600 | 700 | 800;
  italic?: boolean;
}): string {
  const family =
    opts.role === 'hud'
      ? "'Rajdhani', 'Montserrat', system-ui, sans-serif"
      : "'Montserrat', 'Rajdhani', system-ui, sans-serif";
  const style = opts.italic ? 'italic ' : '';
  const weight = opts.weight ?? (opts.role === 'hud' ? 700 : 800);
  return `${style}${weight} ${Math.round(opts.size)}px ${family}`;
}

export function measureHdText(
  ctx: CanvasRenderingContext2D,
  text: string,
  opts: { size: number; role?: HdFontRole; weight?: 600 | 700 | 800; italic?: boolean },
): { width: number; height: number } {
  ctx.save();
  ctx.font = buildHdFontString(opts);
  const metrics = ctx.measureText(text);
  ctx.restore();
  return {
    width: Math.ceil(metrics.width),
    height: Math.ceil(opts.size * 1.05),
  };
}

export function drawHdText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  opts: HdTextOptions,
): void {
  ctx.save();
  ctx.font = buildHdFontString(opts);
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'top';

  if (opts.shadowColor) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
  }

  if (opts.strokeColor && (opts.strokeWidth ?? 0) > 0) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = opts.strokeWidth!;
    ctx.strokeStyle = opts.strokeColor;
    ctx.strokeText(text, x, y);
  }

  ctx.fillStyle = opts.color ?? '#ffffff';
  ctx.fillText(text, x, y);
  ctx.restore();
}
