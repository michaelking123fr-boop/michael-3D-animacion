import { drawHdText, measureHdText } from './hdFont';
import { FrameState, ThemeId } from './types';

export interface ProjectedCalloutHd {
  id: string;
  label: string;
  sx: number; // 0..1080
  sy: number; // 0..1920
  anchorOffset?: { x: number; y: number };
  accent?: 'cyan' | 'yellow' | 'orange' | 'red' | 'cream';
  tabColor?: string;
}

function drawVectorBolt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + size * 0.56, y);
  ctx.lineTo(x + size * 0.14, y + size * 0.54);
  ctx.lineTo(x + size * 0.46, y + size * 0.54);
  ctx.lineTo(x + size * 0.32, y + size);
  ctx.lineTo(x + size * 0.86, y + size * 0.42);
  ctx.lineTo(x + size * 0.52, y + size * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGlassBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string,
  stroke: string,
  lineWidth = 2,
  glowColor?: string,
): void {
  ctx.save();
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 18;
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

function drawVectorHazardStripes(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();

  ctx.fillStyle = '#facc15';
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = '#0f172a';
  const step = 18;
  for (let px = -h; px < w + h; px += step) {
    ctx.beginPath();
    ctx.moveTo(x + px, y + h);
    ctx.lineTo(x + px + 9, y + h);
    ctx.lineTo(x + px + 9 + h * 0.55, y);
    ctx.lineTo(x + px + h * 0.55, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function renderHdHud(
  ctx: CanvasRenderingContext2D,
  themeId: ThemeId,
  state: FrameState,
  projectedCallouts: ProjectedCalloutHd[],
  userHandle: string,
): void {
  const W = 1080;
  const H = 1920;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Exact 2-frame white flash on 13.3 transition
  if (state.whiteFlash) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    return;
  }

  const isWorkshop = themeId === 'WORKSHOP';

  // =========================================================
  // 1. TOP HUD BAR (Glassmorphic Synthwave HD or Steel Workshop HD)
  // =========================================================
  if (!isWorkshop) {
    const speedX = 32;
    const speedY = 76;
    const speedW = 410;
    const speedH = 62;

    if (state.x2Event.active && state.x2Event.flashBadge) {
      const pulse = 0.85 + Math.sin(state.x2Event.progress * Math.PI) * 0.15;
      drawGlassBox(
        ctx,
        speedX,
        speedY,
        speedW,
        speedH,
        12,
        `rgba(255, 251, 224, ${pulse.toFixed(2)})`,
        '#facc15',
        4,
        'rgba(250, 204, 21, 0.85)',
      );
      drawVectorBolt(ctx, speedX + 16, speedY + 15, 32, '#dc2626');
      drawHdText(ctx, '¡x2 MÁS RÁPIDO!', speedX + 58, speedY + 14, {
        size: 33,
        role: 'hud',
        weight: 700,
        color: '#dc2626',
        shadowColor: 'rgba(250, 204, 21, 0.6)',
        shadowBlur: 10,
      });
    } else {
      const borderCol = state.isRealSpeed ? '#facc15' : '#38bdf8';
      const glowCol = state.isRealSpeed
        ? 'rgba(250, 204, 21, 0.35)'
        : 'rgba(56, 189, 248, 0.35)';
      const labelText = state.isRealSpeed
        ? '▶ VELOCIDAD REAL'
        : `‖ SLOW-MO 1/${state.speedDenom}`;
      drawGlassBox(
        ctx,
        speedX,
        speedY,
        speedW,
        speedH,
        12,
        'rgba(8, 12, 28, 0.78)',
        borderCol,
        2.5,
        glowCol,
      );
      drawHdText(ctx, labelText, speedX + 20, speedY + 14, {
        size: 32,
        role: 'hud',
        weight: 700,
        color: borderCol,
      });
    }

    // 6 crisp glowing progress squares beneath left speed pill
    for (let i = 0; i < 6; i++) {
      const sx = speedX + i * 40;
      const sy = speedY + speedH + 14;
      const active = i < state.progressSteps;
      ctx.save();
      ctx.fillStyle = active ? '#facc15' : 'rgba(30, 41, 59, 0.72)';
      if (active) {
        ctx.shadowColor = 'rgba(250, 204, 21, 0.55)';
        ctx.shadowBlur = 10;
      }
      ctx.beginPath();
      ctx.roundRect(sx, sy, 28, 14, 4);
      ctx.fill();
      ctx.strokeStyle = active ? '#fef08a' : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Right Glassmorphic RPM Box + 16 Crisp LEDs
    const rpmW = 340;
    const rpmH = 88;
    const rpmX = W - rpmW - 32;
    const rpmY = 76;
    drawGlassBox(
      ctx,
      rpmX,
      rpmY,
      rpmW,
      rpmH,
      12,
      'rgba(8, 12, 28, 0.78)',
      '#38bdf8',
      2.5,
      'rgba(56, 189, 248, 0.3)',
    );

    const rpmFormatted = state.rpm.toLocaleString('es-ES');
    drawHdText(ctx, `${rpmFormatted} RPM`, rpmX + rpmW - 18, rpmY + 12, {
      size: 34,
      role: 'hud',
      weight: 700,
      color: '#f8fafc',
      align: 'right',
    });

    for (let i = 0; i < 16; i++) {
      const lx = rpmX + 18 + i * 19;
      const ly = rpmY + 56;
      const lit = i < state.ledCount;
      let col = 'rgba(30, 41, 59, 0.75)';
      if (lit) {
        if (i < 10) col = '#34d399';
        else if (i < 14) col = '#facc15';
        else col = '#ef4444';
      }
      ctx.save();
      ctx.fillStyle = col;
      if (lit) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      ctx.roundRect(lx, ly, 13, 16, 3);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // WORKSHOP HD TOP HUD
    const pillX = 32;
    const pillY = 76;
    const pillW = 340;
    const pillH = 66;

    if (state.x2Event.active && state.x2Event.flashBadge) {
      drawGlassBox(ctx, pillX, pillY, pillW, pillH, 14, '#fefce8', '#0f172a', 3);
      drawVectorBolt(ctx, pillX + 16, pillY + 17, 32, '#ef4444');
      drawHdText(ctx, '¡x2 MÁS RÁPIDO!', pillX + 56, pillY + 16, {
        size: 31,
        role: 'hud',
        weight: 700,
        color: '#dc2626',
      });
    } else {
      drawGlassBox(ctx, pillX, pillY, pillW, pillH, 14, '#facc15', '#0f172a', 3);
      ctx.save();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(pillX + 6, pillY + 6, 16, pillH - 12, 6);
      ctx.fill();
      ctx.restore();
      const pillLabel = state.isRealSpeed ? 'VELOCIDAD REAL' : `${state.speedDenom}× LENTO`;
      drawHdText(ctx, pillLabel, pillX + 36, pillY + 16, {
        size: 31,
        role: 'hud',
        weight: 700,
        color: '#0f172a',
      });
    }

    // Center 12-bar steel progress rack
    const rackX = 392;
    const rackY = 72;
    const rackW = 292;
    const rackH = 74;
    drawGlassBox(ctx, rackX, rackY, rackW, rackH, 12, 'rgba(15, 23, 42, 0.88)', '#334155', 2);
    const activeBars = Math.max(1, Math.min(12, Math.round((state.ledCount / 16) * 12)));
    for (let i = 0; i < 12; i++) {
      const bx = rackX + 18 + i * 22;
      const bh = 18 + Math.round(i * 2.6);
      const by = rackY + rackH - 12 - bh;
      const lit = i < activeBars;
      ctx.fillStyle = lit ? '#f8fafc' : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(bx, by, 14, bh, 3);
      ctx.fill();
      ctx.fillStyle = lit ? '#facc15' : '#475569';
      ctx.beginPath();
      ctx.roundRect(bx - 1, by, 16, 6, 2);
      ctx.fill();
    }

    // Right RPM steel badge + emerald LCD readout
    const rightW = 344;
    const rightH = 66;
    const rightX = W - rightW - 32;
    const rightY = 76;
    drawGlassBox(ctx, rightX, rightY, rightW, rightH, 12, '#facc15', '#0f172a', 3);
    drawHdText(ctx, 'RPM', rightX + 18, rightY + 17, {
      size: 30,
      role: 'hud',
      weight: 700,
      color: '#0f172a',
    });

    // Emerald LCD inset
    drawGlassBox(ctx, rightX + 94, rightY + 8, 200, rightH - 16, 8, '#064e3b', '#0f172a', 2);
    const rpmStr = state.rpm.toLocaleString('es-ES');
    drawHdText(ctx, rpmStr, rightX + 282, rightY + 16, {
      size: 32,
      role: 'hud',
      weight: 700,
      color: '#6ee7b7',
      align: 'right',
    });
    drawVectorBolt(ctx, rightX + 304, rightY + 18, 28, '#0f172a');
  }

  // Optional @TuUsuario ONLY when user filled it in StudioPanel (empty by default)
  const trimmedHandle = userHandle.trim();
  if (trimmedHandle.length > 0) {
    drawHdText(ctx, trimmedHandle, W - 36, 174, {
      size: 26,
      role: 'hud',
      weight: 700,
      color: 'rgba(248, 250, 252, 0.82)',
      shadowColor: 'rgba(0, 0, 0, 0.75)',
      align: 'right',
    });
  }

  // =========================================================
  // 2. TITLE, SUBTITLE & PROCESS CHIPS
  // =========================================================
  let chipsBottomY = 340;
  if (state.titleLines.length > 0) {
    const isTwoLine = state.titleLines.length > 1;
    const fontSize = isTwoLine ? 62 : 52;

    // Typewriter reveal for looping hook
    let remaining = state.titleVisibleChars;
    const clippedLines = state.titleLines.map((line) => {
      if (remaining >= line.length) {
        remaining -= line.length;
        return line;
      }
      const sub = line.slice(0, Math.max(0, remaining));
      remaining = 0;
      return sub;
    });

    const lineWidths = state.titleLines.map((l) =>
      measureHdText(ctx, l, { size: fontSize, role: 'display', weight: 800 }).width,
    );
    const maxW = Math.max(...lineWidths, 360);
    const padX = isWorkshop ? 64 : 48;
    const padY = 24;
    const lineH = Math.round(fontSize * 1.15);
    const boxW = Math.min(W - 64, maxW + padX * 2);
    const boxH = clippedLines.length * lineH + padY * 2;
    const boxX = Math.round((W - boxW) / 2);
    const boxY = 188;

    if (!isWorkshop) {
      drawGlassBox(
        ctx,
        boxX,
        boxY,
        boxW,
        boxH,
        18,
        'rgba(8, 12, 28, 0.76)',
        'rgba(248, 250, 252, 0.88)',
        2.5,
        'rgba(15, 23, 42, 0.65)',
      );
    } else {
      drawGlassBox(ctx, boxX, boxY, boxW, boxH, 14, '#fefce8', '#0f172a', 3);
      drawVectorHazardStripes(ctx, boxX + 8, boxY + 8, 22, boxH - 16, 6);
      drawVectorHazardStripes(ctx, boxX + boxW - 30, boxY + 8, 22, boxH - 16, 6);
    }

    // Chapter badge circle if present
    if (state.chapterNumber !== null) {
      const badgeX = boxX - 8;
      const badgeY = boxY + 10;
      ctx.save();
      ctx.fillStyle = isWorkshop ? '#dc2626' : '#ef4444';
      ctx.shadowColor = 'rgba(239, 68, 68, 0.55)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(badgeX, badgeY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      drawHdText(ctx, String(state.chapterNumber), badgeX, badgeY - 17, {
        size: 32,
        role: 'display',
        weight: 800,
        color: '#ffffff',
        align: 'center',
      });
    }

    // Render each line with keyword highlighted cleanly without spacing drift
    let curY = boxY + padY + 4;
    const baseTextCol = isWorkshop ? '#0f172a' : '#ffffff';
    const hiTextCol = isWorkshop ? '#dc2626' : '#facc15';

    clippedLines.forEach((line) => {
      const hiWord = state.titleHighlightWord;
      if (hiWord && line.includes(hiWord)) {
        const pos = line.indexOf(hiWord);
        const before = line.slice(0, pos);
        const after = line.slice(pos + hiWord.length);
        const wFull = measureHdText(ctx, line, { size: fontSize, role: 'display', weight: 800 }).width;
        const wBefore = before
          ? measureHdText(ctx, before, { size: fontSize, role: 'display', weight: 800 }).width
          : 0;
        const wHi = measureHdText(ctx, hiWord, { size: fontSize, role: 'display', weight: 800 }).width;
        let cx = Math.round((W - wFull) / 2);
        if (before) {
          drawHdText(ctx, before, cx, curY, {
            size: fontSize,
            role: 'display',
            weight: 800,
            color: baseTextCol,
          });
          cx += wBefore;
        }
        drawHdText(ctx, hiWord, cx, curY, {
          size: fontSize,
          role: 'display',
          weight: 800,
          color: hiTextCol,
        });
        cx += wHi;
        if (after) {
          drawHdText(ctx, after, cx, curY, {
            size: fontSize,
            role: 'display',
            weight: 800,
            color: baseTextCol,
          });
        }
      } else {
        drawHdText(ctx, line, W / 2, curY, {
          size: fontSize,
          role: 'display',
          weight: 800,
          color: baseTextCol,
          align: 'center',
        });
      }
      curY += lineH;
    });

    chipsBottomY = boxY + boxH + 14;

    // Subtitle plaque
    if (state.subtitleText) {
      const subM = measureHdText(ctx, state.subtitleText, { size: 30, role: 'hud', weight: 700 });
      const subW = Math.min(W - 64, subM.width + 52);
      const subH = 52;
      const subX = Math.round((W - subW) / 2);
      const subY = boxY + boxH + 14;
      if (!isWorkshop) {
        drawGlassBox(
          ctx,
          subX,
          subY,
          subW,
          subH,
          10,
          'rgba(8, 12, 28, 0.8)',
          '#facc15',
          2,
          'rgba(250, 204, 21, 0.28)',
        );
        drawHdText(ctx, state.subtitleText, W / 2, subY + 11, {
          size: 30,
          role: 'hud',
          weight: 700,
          color: '#facc15',
          align: 'center',
        });
      } else {
        drawGlassBox(ctx, subX, subY, subW, subH, 10, '#dc2626', '#0f172a', 2.5);
        drawHdText(ctx, state.subtitleText, W / 2, subY + 11, {
          size: 30,
          role: 'hud',
          weight: 700,
          color: '#fefce8',
          align: 'center',
        });
      }
      chipsBottomY = subY + subH + 12;
    }

    // Stylized Process Chips (ESCAPE · COMPRESOR · EJE · BOOST)
    if (state.chips.length > 0) {
      const chipGap = 12;
      const chipPad = 24;
      const widths = state.chips.map(
        (c) => measureHdText(ctx, c, { size: 26, role: 'hud', weight: 700 }).width + chipPad * 2,
      );
      const totalChipW = widths.reduce((a, b) => a + b, 0) + (widths.length - 1) * chipGap;
      let cx = Math.round((W - totalChipW) / 2);
      const cy = boxY + boxH + 18;

      state.chips.forEach((chip, i) => {
        const cw = widths[i];
        const ch = 46;
        const active = i === state.activeChipIndex;
        if (!isWorkshop) {
          drawGlassBox(
            ctx,
            cx,
            cy,
            cw,
            ch,
            10,
            active ? 'rgba(56, 189, 248, 0.92)' : 'rgba(15, 23, 42, 0.78)',
            active ? '#ffffff' : 'rgba(56, 189, 248, 0.28)',
            active ? 2 : 1.5,
            active ? 'rgba(56, 189, 248, 0.45)' : undefined,
          );
          drawHdText(ctx, chip, cx + cw / 2, cy + 10, {
            size: 26,
            role: 'hud',
            weight: 700,
            color: active ? '#06101f' : '#94a3b8',
            align: 'center',
          });
        } else {
          drawGlassBox(
            ctx,
            cx,
            cy,
            cw,
            ch,
            10,
            active ? '#facc15' : 'rgba(15, 23, 42, 0.85)',
            '#0f172a',
            2,
          );
          drawHdText(ctx, chip, cx + cw / 2, cy + 10, {
            size: 26,
            role: 'hud',
            weight: 700,
            color: active ? '#0f172a' : '#94a3b8',
            align: 'center',
          });
        }
        cx += cw + chipGap;
      });
      chipsBottomY = cy + 46 + 16;
    }
  }

  // =========================================================
  // 3. BOOST PRESSURE BAR (Top-left below chips when requested so it never overlaps Intercooler)
  // =========================================================
  if (state.boostBar !== null) {
    const bx = 36;
    const by = state.boostBarPlacement === 'top-left' ? Math.max(380, chipsBottomY) : 1410;
    const bw = 370;
    const bh = 84;
    const border = isWorkshop ? '#facc15' : '#38bdf8';

    drawGlassBox(
      ctx,
      bx,
      by,
      bw,
      bh,
      12,
      'rgba(8, 12, 28, 0.82)',
      border,
      2,
      'rgba(56, 189, 248, 0.25)',
    );
    drawHdText(ctx, `BOOST ${state.boostBar.toFixed(1)} BAR`, bx + 18, by + 12, {
      size: 28,
      role: 'hud',
      weight: 700,
      color: '#f8fafc',
    });

    const trackX = bx + 18;
    const trackY = by + 50;
    const trackW = bw - 36;
    const trackH = 18;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, trackW, trackH, 9);
    ctx.fill();

    const fillRatio = Math.min(1, state.boostBar / 1.8);
    const barGrad = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
    barGrad.addColorStop(0, '#38bdf8');
    barGrad.addColorStop(0.65, '#facc15');
    barGrad.addColorStop(1, '#f97316');
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(trackX, trackY, Math.max(18, Math.round(trackW * fillRatio)), trackH, 9);
    ctx.fill();
  }

  // =========================================================
  // 4. PROJECTED 3D -> 2D CALLOUTS (2px leader lines + glowing target dot)
  // =========================================================
  for (const c of projectedCallouts) {
    const textW = measureHdText(ctx, c.label, { size: 28, role: 'hud', weight: 700 }).width;
    const tagW = textW + (isWorkshop ? 52 : 40);
    const tagH = 50;

    let labelX = c.anchorOffset ? c.anchorOffset.x - Math.round(tagW / 2) : c.sx - Math.round(tagW / 2);
    let labelY = c.anchorOffset ? c.anchorOffset.y : Math.min(c.sy - 110, 1450);
    labelX = Math.max(24, Math.min(W - tagW - 24, labelX));
    labelY = Math.max(460, Math.min(1560, labelY));

    const targetX = Math.max(32, Math.min(W - 32, c.sx));
    const targetY = Math.max(380, Math.min(1620, c.sy));
    const lineStartX = labelX + Math.round(tagW / 2);
    const lineStartY = labelY < targetY ? labelY + tagH : labelY;

    const lineCol = isWorkshop
      ? '#fefce8'
      : c.accent === 'yellow'
        ? '#facc15'
        : c.accent === 'orange'
          ? '#fb923c'
          : '#38bdf8';

    // Smooth anti-aliased 2px leader line with subtle glow
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lineStartX, lineStartY);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();

    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = lineCol;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(lineStartX, lineStartY);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();
    ctx.restore();

    // Glowing circular target dot
    ctx.save();
    ctx.fillStyle = lineCol;
    ctx.shadowColor = lineCol;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(targetX, targetY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // Callout Plaque
    if (!isWorkshop) {
      drawGlassBox(
        ctx,
        labelX,
        labelY,
        tagW,
        tagH,
        10,
        'rgba(8, 12, 28, 0.84)',
        lineCol,
        2,
        `${lineCol}44`,
      );
      drawHdText(ctx, c.label, labelX + tagW / 2, labelY + 11, {
        size: 28,
        role: 'hud',
        weight: 700,
        color: lineCol,
        align: 'center',
      });
    } else {
      drawGlassBox(ctx, labelX, labelY, tagW, tagH, 10, '#fefce8', '#0f172a', 2.5);
      ctx.save();
      ctx.fillStyle = c.tabColor ?? '#dc2626';
      ctx.beginPath();
      ctx.roundRect(labelX + 5, labelY + 5, 12, tagH - 10, 4);
      ctx.fill();
      ctx.restore();
      drawHdText(ctx, c.label, labelX + 28, labelY + 11, {
        size: 28,
        role: 'hud',
        weight: 700,
        color: '#0f172a',
      });
    }
  }

  // =========================================================
  // 5. SIGNATURE ¡x2 MÁS RÁPIDO! LUMINOUS SHOCKWAVE & GOLD x2 POP
  // =========================================================
  if (state.x2Event.active) {
    ctx.save();
    const alpha = Math.max(0, state.x2Event.ringAlpha);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(2)})`;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
    ctx.shadowBlur = 28;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, state.x2Event.ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Secondary bright gold inner ring
    ctx.strokeStyle = `rgba(250, 204, 21, ${(alpha * 0.7).toFixed(2)})`;
    ctx.shadowColor = 'rgba(250, 204, 21, 0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, Math.max(14, state.x2Event.ringRadius * 0.78), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const x2Size = Math.round(92 * state.x2Event.stickerScale);
    drawHdText(ctx, '×2', 180, 620, {
      size: x2Size,
      role: 'sticker',
      weight: 800,
      italic: true,
      color: '#facc15',
      strokeColor: '#090d16',
      strokeWidth: 12,
      shadowColor: 'rgba(250, 204, 21, 0.85)',
      shadowBlur: 24,
      align: 'center',
    });
  }

  // =========================================================
  // 6. VECTOR COMIC STICKER (¡PSSH!)
  // =========================================================
  if (state.comicSticker) {
    const st = state.comicSticker;
    const size = Math.round(74 * st.scale);
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(-0.08);
    drawHdText(ctx, st.text, 0, 0, {
      size,
      role: 'sticker',
      weight: 800,
      italic: st.italic,
      color: st.color,
      strokeColor: '#060914',
      strokeWidth: 12,
      shadowColor: 'rgba(56, 189, 248, 0.7)',
      shadowBlur: 24,
      align: 'center',
      baseline: 'middle',
    });
    ctx.restore();
  }

  // =========================================================
  // 7. TILTED RED "VELOCIDAD REAL" STAMP (13.3 - 13.4, no duplicate RPM box)
  // =========================================================
  if (state.realSpeedStamp) {
    const stampText = 'VELOCIDAD REAL';
    const sm = measureHdText(ctx, stampText, {
      size: 46,
      role: 'sticker',
      weight: 800,
      italic: true,
    });
    const sw = sm.width + 72;
    const sh = 76;
    ctx.save();
    ctx.translate(W / 2, 340);
    ctx.rotate(-0.045);
    drawGlassBox(
      ctx,
      -sw / 2,
      -sh / 2,
      sw,
      sh,
      14,
      'rgba(220, 38, 38, 0.94)',
      '#ffffff',
      3.5,
      'rgba(239, 68, 68, 0.6)',
    );
    drawHdText(ctx, stampText, 0, 2, {
      size: 46,
      role: 'sticker',
      weight: 800,
      italic: true,
      color: '#ffffff',
      align: 'center',
      baseline: 'middle',
    });
    ctx.restore();
  }

  // =========================================================
  // 8. ANSWER BANNER (inside safe zone above bottom 15%)
  // =========================================================
  if (state.responseBanner) {
    const rm = measureHdText(ctx, state.responseBanner, { size: 32, role: 'hud', weight: 700 });
    const rw = Math.min(W - 64, rm.width + 64);
    const rh = 58;
    const rx = Math.round((W - rw) / 2);
    const ry = 1520;
    if (!isWorkshop) {
      drawGlassBox(
        ctx,
        rx,
        ry,
        rw,
        rh,
        12,
        'rgba(8, 12, 28, 0.85)',
        '#facc15',
        2.5,
        'rgba(250, 204, 21, 0.35)',
      );
      drawHdText(ctx, state.responseBanner, W / 2, ry + 13, {
        size: 32,
        role: 'hud',
        weight: 700,
        color: '#facc15',
        align: 'center',
      });
    } else {
      drawGlassBox(ctx, rx, ry, rw, rh, 12, '#facc15', '#0f172a', 3);
      drawHdText(ctx, state.responseBanner, W / 2, ry + 13, {
        size: 32,
        role: 'hud',
        weight: 700,
        color: '#0f172a',
        align: 'center',
      });
    }
  }

  // =========================================================
  // 9. HD CIRCULAR SPEEDOMETER (Clean integer "200" KM/H, NO leading dot)
  // =========================================================
  if (state.kmh !== null) {
    const gx = 918;
    const gy = 1524;
    const gr = 84;

    ctx.save();
    ctx.fillStyle = 'rgba(8, 12, 28, 0.86)';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isWorkshop ? '#fefce8' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Smooth graduated ticks around arc
    for (let i = 0; i <= 10; i++) {
      const ang = Math.PI * 0.75 + (i / 10) * (Math.PI * 1.5);
      const rOuter = gr - 10;
      const rInner = gr - 20;
      ctx.strokeStyle = i < 4 ? '#34d399' : i < 8 ? '#facc15' : '#ef4444';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(ang) * rInner, gy + Math.sin(ang) * rInner);
      ctx.lineTo(gx + Math.cos(ang) * rOuter, gy + Math.sin(ang) * rOuter);
      ctx.stroke();
    }

    // Needle
    const speedRatio = Math.min(1, state.kmh / 240);
    const nAng = Math.PI * 0.75 + speedRatio * (Math.PI * 1.5);
    ctx.strokeStyle = '#fb923c';
    ctx.shadowColor = 'rgba(251, 146, 60, 0.75)';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(nAng) * (gr - 24), gy + Math.sin(nAng) * (gr - 24));
    ctx.stroke();

    // Center cap
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(gx, gy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Clean integer readout inside dial (NO stray leading dot)
    drawHdText(ctx, String(Math.round(state.kmh)), gx, gy + 24, {
      size: 38,
      role: 'hud',
      weight: 700,
      color: '#facc15',
      align: 'center',
    });

    // KM/H glass plaque to the left
    drawGlassBox(
      ctx,
      gx - 208,
      gy + 16,
      110,
      46,
      10,
      'rgba(8, 12, 28, 0.85)',
      isWorkshop ? '#fefce8' : '#38bdf8',
      2,
    );
    drawHdText(ctx, 'KM/H', gx - 153, gy + 25, {
      size: 28,
      role: 'hud',
      weight: 700,
      color: '#ffffff',
      align: 'center',
    });
  }

  ctx.restore();
}
