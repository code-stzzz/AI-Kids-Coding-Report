export function drawRadarLabel(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, canvasSize: number) {
  if (ctx.textAlign === 'left') x = Math.min(x, canvasSize - 76);
  if (ctx.textAlign === 'right') x = Math.max(x, 76);
  const width = Math.min(150, ctx.textAlign === 'center'
    ? 2 * Math.min(x, canvasSize - x) - 12
    : (ctx.textAlign === 'right' ? x : canvasSize - x) - 6);
  const lines: string[] = [];
  let line = '';
  for (const char of label) {
    if (line && ctx.measureText(line + char).width > width) {
      lines.push(line.trim());
      line = '';
    }
    line += char;
  }
  if (line) lines.push(line.trim());
  const lineHeight = 15;
  const top = ctx.textBaseline === 'bottom' ? y - (lines.length - 1) * lineHeight
    : ctx.textBaseline === 'top' ? y : y - (lines.length - 1) * lineHeight / 2;
  lines.forEach((text, index) => ctx.fillText(text, x, top + index * lineHeight, width));
}
