import React, { useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Upload,
  Film,
  Grid,
  ChevronLeft,
  ChevronRight,
  Music,
  Volume2,
  X,
} from 'lucide-react';
import { MACHINE_CATALOG, TOTAL_BEATS, TOTAL_FRAMES, FRAMES_PER_BEAT } from '../engine/timeline';
import { AudioConfig, ExportStatus, FrameState, MachineId, ThemeId } from '../engine/types';

interface StudioPanelProps {
  machineId: MachineId;
  onSelectMachine: (id: MachineId) => void;
  themeId: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  userHandle: string;
  onChangeUserHandle: (val: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onRestart: () => void;
  frameIndex: number;
  onSeekFrame: (frame: number) => void;
  frameState: FrameState;
  audioConfig: AudioConfig;
  onUpdateAudioConfig: (patch: Partial<AudioConfig>) => void;
  onUploadAudio: (file: File) => void;
  onClearCustomAudio: () => void;
  exportStatus: ExportStatus;
  onExportMp4: () => void;
  onExportQaSheet: () => void;
}

const CHAPTER_JUMPS = [
  { label: 'Gancho', beat: 0, frame: 0 },
  { label: 'Buceo', beat: 4, frame: 4 * FRAMES_PER_BEAT },
  { label: 'Cap. 1', beat: 8, frame: 8 * FRAMES_PER_BEAT },
  { label: 'Cap. 2', beat: 16, frame: 16 * FRAMES_PER_BEAT },
  { label: 'Cap. 3', beat: 24, frame: 24 * FRAMES_PER_BEAT },
  { label: 'Cap. 4', beat: 32, frame: 32 * FRAMES_PER_BEAT },
  { label: 'Todo', beat: 36, frame: 36 * FRAMES_PER_BEAT },
  { label: '¡PSSH!', beat: 41, frame: 41 * FRAMES_PER_BEAT + 10 },
  { label: 'Rampa', beat: 44, frame: 44 * FRAMES_PER_BEAT },
  { label: '1× Real', beat: 50, frame: 50 * FRAMES_PER_BEAT + 4 },
  { label: 'Loop', beat: 56, frame: 56 * FRAMES_PER_BEAT },
];

export const StudioPanel: React.FC<StudioPanelProps> = ({
  machineId,
  onSelectMachine,
  themeId,
  onSelectTheme,
  userHandle,
  onChangeUserHandle,
  isPlaying,
  onTogglePlay,
  onRestart,
  frameIndex,
  onSeekFrame,
  frameState,
  audioConfig,
  onUpdateAudioConfig,
  onUploadAudio,
  onClearCustomAudio,
  exportStatus,
  onExportMp4,
  onExportQaSheet,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentBeatInt = Math.floor(frameIndex / FRAMES_PER_BEAT);
  const disabledExport = exportStatus.active;

  return (
    <aside
      aria-label="Panel de Estudio"
      className="flex w-full flex-col gap-5 rounded-xl border border-slate-800/90 bg-[#12151f] p-5 lg:max-w-[520px]"
    >
      {/* Header */}
      <div className="border-b border-slate-800 pb-4">
        <h1 className="text-xl font-bold tracking-tight text-white">Pixel Machine Studio</h1>
        <p className="mt-1 text-sm text-slate-400">
          Estudio 3D PBR cinematográfico 1080×1920 nativo a 60 FPS
        </p>
      </div>

      {/* Machine & Theme Selection */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="machine-select"
            className="mb-1.5 block text-xs font-semibold text-slate-300"
          >
            Máquina
          </label>
          <select
            id="machine-select"
            value={machineId}
            disabled={disabledExport}
            onChange={(e) => onSelectMachine(e.target.value as MachineId)}
            className="w-full rounded-lg border border-slate-700 bg-[#0b0d13] px-3 py-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
          >
            {Object.values(MACHINE_CATALOG).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-semibold text-slate-300">Tema visual</span>
          <div
            role="group"
            aria-label="Selector de tema visual"
            className="grid grid-cols-2 gap-1 rounded-lg border border-slate-700 bg-[#0b0d13] p-1"
          >
            <button
              type="button"
              disabled={disabledExport}
              onClick={() => onSelectTheme('SYNTHWAVE')}
              aria-pressed={themeId === 'SYNTHWAVE'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                themeId === 'SYNTHWAVE'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              SYNTHWAVE
            </button>
            <button
              type="button"
              disabled={disabledExport}
              onClick={() => onSelectTheme('WORKSHOP')}
              aria-pressed={themeId === 'WORKSHOP'}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                themeId === 'WORKSHOP'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              WORKSHOP
            </button>
          </div>
        </div>
      </div>

      {/* Optional Watermark */}
      <div>
        <label
          htmlFor="user-handle-input"
          className="mb-1.5 block text-xs font-semibold text-slate-300"
        >
          Marca de agua opcional (vacío por defecto)
        </label>
        <input
          id="user-handle-input"
          type="text"
          maxLength={24}
          value={userHandle}
          disabled={disabledExport}
          onChange={(e) => onChangeUserHandle(e.target.value)}
          placeholder="@TuUsuario"
          className="w-full rounded-lg border border-slate-700 bg-[#0b0d13] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
        />
      </div>

      {/* Playback & 64-Beat Timeline */}
      <div className="border-t border-slate-800 pt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabledExport}
              onClick={onTogglePlay}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 whitespace-nowrap"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {isPlaying ? 'Pausar' : 'Reproducir'}
            </button>
            <button
              type="button"
              disabled={disabledExport}
              onClick={onRestart}
              aria-label="Reiniciar al cuadro 0"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b0d13] px-3 py-2 text-sm font-medium text-slate-200 hover:border-slate-500 disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={disabledExport}
              onClick={() => onSeekFrame((frameIndex - 1 + TOTAL_FRAMES) % TOTAL_FRAMES)}
              aria-label="Cuadro anterior"
              className="rounded-md border border-slate-700 bg-[#0b0d13] p-2 text-slate-300 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={disabledExport}
              onClick={() => onSeekFrame((frameIndex + 1) % TOTAL_FRAMES)}
              aria-label="Cuadro siguiente"
              className="rounded-md border border-slate-700 bg-[#0b0d13] p-2 text-slate-300 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live Telemetry Readout (clean unboxed text) */}
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 font-mono-tabular">
          <span>
            {frameState.isRealSpeed ? '1× REAL' : `1/${frameState.speedDenom} LENTO`} ·{' '}
            {frameState.rpm.toLocaleString('es-ES')} RPM
          </span>
          <span>
            Cuadro {frameIndex}/{TOTAL_FRAMES - 1} · {frameState.timeSec.toFixed(2)}s
          </span>
        </div>

        {/* Beat Scrubber (1..64) */}
        <div className="mb-3">
          <label htmlFor="beat-scrubber" className="sr-only">
            Línea de tiempo por beat (1 a 64)
          </label>
          <input
            id="beat-scrubber"
            type="range"
            min={0}
            max={TOTAL_BEATS - 1}
            step={1}
            value={currentBeatInt}
            disabled={disabledExport}
            onChange={(e) => onSeekFrame(Number(e.target.value) * FRAMES_PER_BEAT)}
            className="w-full accent-sky-400"
          />
        </div>

        {/* Quick Chapter Jump Buttons */}
        <div className="flex flex-wrap gap-1.5">
          {CHAPTER_JUMPS.map((ch) => {
            const active =
              currentBeatInt >= ch.beat &&
              (CHAPTER_JUMPS.find((n) => n.beat > ch.beat)?.beat ?? TOTAL_BEATS) > currentBeatInt;
            return (
              <button
                key={ch.label}
                type="button"
                disabled={disabledExport}
                onClick={() => onSeekFrame(ch.frame)}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-400 text-slate-950'
                    : 'border border-slate-700/80 bg-[#0b0d13] text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                {ch.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Audio & BPM Sync Section */}
      <div className="border-t border-slate-800 pt-4">
        <div className="mb-3 flex flex-wrap items-center gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={audioConfig.musicEnabled}
              disabled={disabledExport}
              onChange={(e) => onUpdateAudioConfig({ musicEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-sky-400"
            />
            <Music className="h-4 w-4 text-sky-400" />
            <span>Música</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={audioConfig.sfxEnabled}
              disabled={disabledExport}
              onChange={(e) => onUpdateAudioConfig({ sfxEnabled: e.target.checked })}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-sky-400"
            />
            <Volume2 className="h-4 w-4 text-amber-400" />
            <span>SFX (-16 dB)</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadAudio(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={disabledExport}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0b0d13] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-sky-400 hover:text-white whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            Subir pista MP3 / WAV (Auto-Sync BPM)
          </button>

          {audioConfig.customAudioName && (
            <button
              type="button"
              onClick={onClearCustomAudio}
              aria-label="Quitar pista personalizada"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-2 text-xs text-slate-300 hover:border-rose-500 hover:text-rose-300"
            >
              <span className="max-w-[130px] truncate">{audioConfig.customAudioName}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="bpm-input"
              className="mb-1 block text-xs text-slate-400 font-mono-tabular"
            >
              BPM ({audioConfig.bpm})
            </label>
            <input
              id="bpm-input"
              type="range"
              min={115}
              max={130}
              step={0.5}
              value={audioConfig.bpm}
              disabled={disabledExport}
              onChange={(e) => onUpdateAudioConfig({ bpm: Number(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>
          <div>
            <label
              htmlFor="offset-input"
              className="mb-1 block text-xs text-slate-400 font-mono-tabular"
            >
              Offset downbeat ({audioConfig.offsetMs} ms)
            </label>
            <input
              id="offset-input"
              type="range"
              min={0}
              max={1000}
              step={10}
              value={audioConfig.offsetMs}
              disabled={disabledExport}
              onChange={(e) => onUpdateAudioConfig({ offsetMs: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>
        </div>
      </div>

      {/* Deterministic Export Section */}
      <div className="border-t border-slate-800 pt-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={disabledExport}
            onClick={onExportMp4}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 disabled:opacity-50 whitespace-nowrap"
          >
            <Film className="h-4 w-4" />
            Exportar Vídeo MP4 1080×1920 (60 FPS)
          </button>

          <button
            type="button"
            disabled={disabledExport}
            onClick={onExportQaSheet}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-[#0b0d13] px-3.5 py-2.5 text-sm font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-50 whitespace-nowrap"
          >
            <Grid className="h-4 w-4" />
            Hoja QA
          </button>
        </div>

        {(exportStatus.active || exportStatus.message || exportStatus.error) && (
          <div className="mt-3 rounded-lg border border-slate-800 bg-[#0b0d13] p-3">
            {exportStatus.active && (
              <div className="mb-2 h-2 w-full overflow-hidden rounded bg-slate-800">
                <div
                  className="h-full bg-sky-400 transition-transform"
                  style={{ width: `${Math.round(exportStatus.progress * 100)}%` }}
                />
              </div>
            )}
            {exportStatus.error ? (
              <p className="text-xs text-rose-400">{exportStatus.error}</p>
            ) : (
              <p className="text-xs text-slate-300 font-mono-tabular">
                {exportStatus.message} ({Math.round(exportStatus.progress * 100)}%)
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
