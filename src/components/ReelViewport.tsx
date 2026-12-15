import React from 'react';
import { FrameState, MachineId, ThemeId } from '../engine/types';

interface ReelViewportProps {
  displayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  frameState: FrameState;
  machineId: MachineId;
  themeId: ThemeId;
}

export const ReelViewport: React.FC<ReelViewportProps> = ({
  displayCanvasRef,
  frameState,
  machineId,
  themeId,
}) => {
  return (
    <section
      aria-label="Monitor vertical 9:16 (1080×1920)"
      className="flex flex-col items-center justify-center"
    >
      <div className="relative rounded-xl border border-slate-800 bg-[#07080c] p-2 shadow-2xl">
        <canvas
          ref={displayCanvasRef}
          width={1080}
          height={1920}
          data-testid="reel-canvas"
          data-machine={machineId}
          data-theme={themeId}
          data-frame={frameState.frameIndex}
          data-bar={frameState.bar}
          data-beat={Math.floor(frameState.globalBeat) + 1}
          data-rpm={frameState.rpm}
          data-speed-denom={frameState.speedDenom}
          className="hd-canvas block h-[min(82vh,840px)] w-auto max-w-full rounded-lg bg-[#050814]"
          style={{ aspectRatio: '9 / 16' }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400 font-mono-tabular">
        <span>1080×1920 Full HD · PBR</span>
        <span aria-hidden="true">·</span>
        <span>60 FPS</span>
        <span aria-hidden="true">·</span>
        <span>
          Compás {frameState.bar}/16 · Beat {Math.floor(frameState.globalBeat) + 1}/64
        </span>
      </div>
    </section>
  );
};
