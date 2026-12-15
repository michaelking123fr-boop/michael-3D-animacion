import { hashInt } from './prng';
import { FrameState, ThemeId } from './types';

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return a + (b - a) * c;
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const na = parseInt(hexA.slice(1), 16);
  const nb = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((na >> 16) & 255, (nb >> 16) & 255, c));
  const g = Math.round(lerp((na >> 8) & 255, (nb >> 8) & 255, c));
  const b = Math.round(lerp(na & 255, nb & 255, c));
  return `rgb(${r},${g},${b})`;
}

export function renderHdBackground(
  ctx: CanvasRenderingContext2D,
  themeId: ThemeId,
  state: FrameState,
): void {
  const W = 1080;
  const H = 1920;
  ctx.save();
  ctx.imageSmoothingEnabled = true;

  if (themeId === 'WORKSHOP') {
    // Dark engineering studio (#0b1120 -> #1e293b) with soft radial spotlight
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.48, 80, W * 0.5, H * 0.5, H * 0.72);
    bgGrad.addColorStop(0, '#1e293b');
    bgGrad.addColorStop(0.55, '#111827');
    bgGrad.addColorStop(1, '#070b14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle precision engineering radial rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 2;
    for (let r = 240; r <= 780; r += 180) {
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Fine engineering blueprint hairline grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Soft studio bokeh dust particles
    for (let i = 0; i < 22; i++) {
      const bx = hashInt(i, 401) * W;
      const by = hashInt(i, 402) * H;
      const br = 3 + hashInt(i, 403) * 8;
      const alpha = 0.05 + hashInt(i, 404) * 0.09;
      ctx.fillStyle = i % 3 === 0 ? `rgba(250, 204, 21, ${alpha})` : `rgba(148, 163, 184, ${alpha})`;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  // SYNTHWAVE HD: Cinematic dusk gradient sky -> deep studio dark (#070b18) in slow-mo
  const dark = state.skyDarkness;
  const horizonY = Math.round(H * 0.54);

  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, lerpColor('#0f0826', '#050812', dark));
  skyGrad.addColorStop(0.35, lerpColor('#2d134d', '#070b18', dark));
  skyGrad.addColorStop(0.68, lerpColor('#7c2459', '#070b18', dark));
  skyGrad.addColorStop(0.88, lerpColor('#d95b43', '#070b18', dark));
  skyGrad.addColorStop(1, lerpColor('#fbbf6a', '#070b18', dark));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, horizonY);

  // Subtle studio glow behind machine during slow-mo
  if (dark > 0.25) {
    const studioGlow = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, 680);
    studioGlow.addColorStop(0, `rgba(56, 189, 248, ${(dark * 0.11).toFixed(3)})`);
    studioGlow.addColorStop(0.55, `rgba(30, 58, 138, ${(dark * 0.08).toFixed(3)})`);
    studioGlow.addColorStop(1, 'rgba(7, 11, 24, 0)');
    ctx.fillStyle = studioGlow;
    ctx.fillRect(0, 0, W, H);
  }

  // Horizon Sunset Sun + Ocean Reflection (fades smoothly to 0 before Bar 3)
  const sunAlpha = Math.max(0, 1 - dark * 1.15);
  if (sunAlpha > 0.02) {
    const sunX = W * 0.5;
    const sunY = horizonY - 40;
    const sunR = 175;

    const sunHalo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.3);
    sunHalo.addColorStop(0, `rgba(253, 224, 71, ${(sunAlpha * 0.45).toFixed(3)})`);
    sunHalo.addColorStop(0.5, `rgba(249, 115, 22, ${(sunAlpha * 0.22).toFixed(3)})`);
    sunHalo.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, horizonY);
    ctx.clip();
    const discGrad = ctx.createLinearGradient(0, sunY - sunR, 0, horizonY);
    discGrad.addColorStop(0, `rgba(255, 247, 214, ${sunAlpha.toFixed(2)})`);
    discGrad.addColorStop(0.55, `rgba(253, 186, 116, ${sunAlpha.toFixed(2)})`);
    discGrad.addColorStop(1, `rgba(244, 114, 182, ${sunAlpha.toFixed(2)})`);
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Smooth Ocean band -> #070b18
  const oceanHeight = 160;
  const oceanGrad = ctx.createLinearGradient(0, horizonY, 0, horizonY + oceanHeight);
  oceanGrad.addColorStop(0, lerpColor('#2d1b4e', '#070b18', dark));
  oceanGrad.addColorStop(1, lerpColor('#150c2b', '#070b18', dark));
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, horizonY, W, oceanHeight);

  if (sunAlpha > 0.03) {
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const ry = horizonY + 8 + t * (oceanHeight - 18);
      const rw = lerp(220, 48, t) + Math.sin(state.roadOffset * Math.PI * 4 + i * 1.4) * 18;
      const alpha = sunAlpha * lerp(0.55, 0.12, t);
      ctx.fillStyle = `rgba(253, 210, 130, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(W * 0.5 - rw * 0.5, ry, rw, 5, 2.5);
      ctx.fill();
    }
  }

  // Smooth Asphalt Highway -> completely fades to #070b18 studio dark by Bar 3
  const roadTop = horizonY + oceanHeight;
  const roadGrad = ctx.createLinearGradient(0, roadTop, 0, H);
  roadGrad.addColorStop(0, lerpColor('#1b1433', '#070b18', dark));
  roadGrad.addColorStop(1, lerpColor('#0b0718', '#050812', dark));
  ctx.fillStyle = roadGrad;
  ctx.fillRect(0, roadTop, W, H - roadTop);

  // Road lines & horizon edge ONLY visible when highway is active (0 during bars 3..13)
  const roadFade = Math.max(0, 1 - dark * 1.18);
  if (roadFade > 0.02) {
    ctx.fillStyle = `rgba(244, 114, 182, ${(roadFade * 0.35).toFixed(3)})`;
    ctx.fillRect(0, roadTop - 2, W, 3);

    const laneTopY = roadTop + 170;
    const laneBotY = H - 220;
    const dashSpan = 260;
    const shiftX = -state.roadOffset * dashSpan * 6;

    // Outer shoulder line
    ctx.strokeStyle = `rgba(250, 204, 21, ${(roadFade * 0.38).toFixed(2)})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, laneBotY + 95);
    ctx.lineTo(W, laneBotY - 12);
    ctx.stroke();

    // Dashed white center divider
    ctx.strokeStyle = `rgba(255, 255, 255, ${(roadFade * 0.72).toFixed(2)})`;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (let k = -2; k < 10; k++) {
      const baseX = (k * dashSpan + shiftX) % (W + dashSpan * 2);
      const x1 = baseX - dashSpan * 0.4;
      const x2 = x1 + 115;
      const t1 = x1 / W;
      const t2 = x2 / W;
      const y1 = lerp(laneTopY + 110, laneTopY - 25, t1);
      const y2 = lerp(laneTopY + 110, laneTopY - 25, t2);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  ctx.restore();
}
