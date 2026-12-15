import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelMachineCompositor } from './engine/pixelRenderer';
import { DEFAULT_BPM, FPS, MACHINE_CATALOG, TOTAL_FRAMES, getMachineFrameState } from './engine/timeline';
import { AudioConfig, ExportStatus, FrameState, MachineId, ThemeId } from './engine/types';
import { renderSynthBuffers } from './engine/audioSynth';
import { analyzeAudioFileBpm } from './engine/beatDetector';
import { exportMp4Video, exportQaContactSheet } from './engine/exporter';
import { ReelViewport } from './components/ReelViewport';
import { StudioPanel } from './components/StudioPanel';

export default function App() {
  const [machineId, setMachineId] = useState<MachineId>('turbo');
  const [themeId, setThemeId] = useState<ThemeId>('SYNTHWAVE');
  const [userHandle, setUserHandle] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [frameIndex, setFrameIndex] = useState<number>(0);
  const [frameState, setFrameState] = useState<FrameState>(() => getMachineFrameState('turbo', 0));

  const [audioConfig, setAudioConfig] = useState<AudioConfig>({
    musicEnabled: true,
    sfxEnabled: true,
    customAudioBuffer: null,
    customAudioName: null,
    bpm: DEFAULT_BPM,
    offsetMs: 0,
  });

  const [exportStatus, setExportStatus] = useState<ExportStatus>({
    active: false,
    mode: null,
    progress: 0,
    message: '',
    error: null,
  });

  const compositorRef = useRef<PixelMachineCompositor | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Refs for stable playback loop without recreating renderer
  const stateRef = useRef({
    machineId,
    themeId,
    userHandle,
    isPlaying,
    frameIndex,
    bpm: audioConfig.bpm,
  });
  stateRef.current = {
    machineId,
    themeId,
    userHandle,
    isPlaying,
    frameIndex,
    bpm: audioConfig.bpm,
  };

  // Live Web Audio playback nodes
  const audioCtxRef = useRef<AudioContext | null>(null);
  const synthBuffersRef = useRef<{
    machineId: MachineId;
    musicBuffer: AudioBuffer;
    sfxBuffer: AudioBuffer;
  } | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const musicGainRef = useRef<GainNode | null>(null);
  const sfxGainRef = useRef<GainNode | null>(null);

  const stopLiveAudio = useCallback(() => {
    for (const s of activeSourcesRef.current) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current = [];
  }, []);

  const startLiveAudioFromFrame = useCallback(
    async (startFrame: number) => {
      stopLiveAudio();
      const cfg = audioConfig;
      if (!cfg.musicEnabled && !cfg.sfxEnabled) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      if (!synthBuffersRef.current || synthBuffersRef.current.machineId !== stateRef.current.machineId) {
        const rendered = await renderSynthBuffers(stateRef.current.machineId, DEFAULT_BPM);
        synthBuffersRef.current = { machineId: stateRef.current.machineId, ...rendered };
      }

      const { musicBuffer, sfxBuffer } = synthBuffersRef.current;
      const offsetSec = (startFrame / FPS) % 32.0;

      const mGain = ctx.createGain();
      mGain.gain.value = cfg.musicEnabled ? 0.56 : 0.0;
      mGain.connect(ctx.destination);
      musicGainRef.current = mGain;

      const sGain = ctx.createGain();
      sGain.gain.value = cfg.sfxEnabled ? 1.0 : 0.0;
      sGain.connect(ctx.destination);
      sfxGainRef.current = sGain;

      const musicSrc = ctx.createBufferSource();
      if (cfg.customAudioBuffer) {
        musicSrc.buffer = cfg.customAudioBuffer;
        musicSrc.loop = true;
        musicSrc.playbackRate.value = DEFAULT_BPM / cfg.bpm;
        const customStart = (offsetSec * (DEFAULT_BPM / cfg.bpm) + cfg.offsetMs / 1000) % cfg.customAudioBuffer.duration;
        musicSrc.connect(mGain);
        musicSrc.start(0, customStart);
      } else {
        musicSrc.buffer = musicBuffer;
        musicSrc.loop = true;
        musicSrc.playbackRate.value = cfg.bpm / DEFAULT_BPM;
        musicSrc.connect(mGain);
        musicSrc.start(0, offsetSec);
      }

      const sfxSrc = ctx.createBufferSource();
      sfxSrc.buffer = sfxBuffer;
      sfxSrc.loop = true;
      sfxSrc.playbackRate.value = cfg.bpm / DEFAULT_BPM;
      sfxSrc.connect(sGain);
      sfxSrc.start(0, offsetSec);

      activeSourcesRef.current = [musicSrc, sfxSrc];
    },
    [audioConfig, stopLiveAudio],
  );

  // Sync mute toggles live without restarting playback
  useEffect(() => {
    if (musicGainRef.current) {
      musicGainRef.current.gain.value = audioConfig.musicEnabled ? 0.56 : 0.0;
    }
    if (sfxGainRef.current) {
      sfxGainRef.current.gain.value = audioConfig.sfxEnabled ? 1.0 : 0.0;
    }
  }, [audioConfig.musicEnabled, audioConfig.sfxEnabled]);

  // Initialize deterministic compositor once on mount
  useEffect(() => {
    const compositor = new PixelMachineCompositor();
    compositorRef.current = compositor;

    const initialState = compositor.renderFrame(0, {
      machineId: stateRef.current.machineId,
      themeId: stateRef.current.themeId,
      userHandle: stateRef.current.userHandle,
    });
    if (displayCanvasRef.current) {
      compositor.copyToDisplayCanvas(displayCanvasRef.current);
    }
    setFrameState(initialState);

    return () => {
      stopLiveAudio();
      compositor.dispose();
      compositorRef.current = null;
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [stopLiveAudio]);

  // Render on demand when paused and controls/scrub change
  useEffect(() => {
    if (isPlaying || exportStatus.active) return;
    const compositor = compositorRef.current;
    if (!compositor) return;

    const next = compositor.renderFrame(frameIndex, {
      machineId,
      themeId,
      bpm: audioConfig.bpm,
      userHandle,
    });
    if (displayCanvasRef.current) {
      compositor.copyToDisplayCanvas(displayCanvasRef.current);
    }
    setFrameState(next);
  }, [frameIndex, machineId, themeId, userHandle, audioConfig.bpm, isPlaying, exportStatus.active]);

  // Deterministic playback loop (software-WebGL paced via setTimeout 80ms; GPU via rAF)
  useEffect(() => {
    if (!isPlaying || exportStatus.active) return;
    const compositor = compositorRef.current;
    if (!compositor) return;

    let timerId = 0;
    let rafId = 0;
    let cancelled = false;
    const startTimeMs = performance.now();
    const startFrame = stateRef.current.frameIndex;

    const step = () => {
      if (cancelled) return;
      const elapsedSec = (performance.now() - startTimeMs) / 1000;
      const speedScale = stateRef.current.bpm / DEFAULT_BPM;
      const exactFrame = Math.floor(startFrame + elapsedSec * FPS * speedScale) % TOTAL_FRAMES;

      const next = compositor.renderFrame(exactFrame, {
        machineId: stateRef.current.machineId,
        themeId: stateRef.current.themeId,
        bpm: stateRef.current.bpm,
        userHandle: stateRef.current.userHandle,
      });
      if (displayCanvasRef.current) {
        compositor.copyToDisplayCanvas(displayCanvasRef.current);
      }

      stateRef.current.frameIndex = exactFrame;
      setFrameIndex(exactFrame);
      setFrameState(next);

      if (compositor.isSoftwareGl) {
        timerId = window.setTimeout(step, 80);
      } else {
        rafId = requestAnimationFrame(step);
      }
    };

    if (compositor.isSoftwareGl) {
      timerId = window.setTimeout(step, 40);
    } else {
      rafId = requestAnimationFrame(step);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      cancelAnimationFrame(rafId);
    };
  }, [isPlaying, exportStatus.active]);

  const handleSelectMachine = (id: MachineId) => {
    setIsPlaying(false);
    stopLiveAudio();
    setMachineId(id);
    setThemeId(MACHINE_CATALOG[id].defaultTheme);
    setFrameIndex(0);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      stopLiveAudio();
    } else {
      setIsPlaying(true);
      void startLiveAudioFromFrame(frameIndex);
    }
  };

  const handleRestart = () => {
    setFrameIndex(0);
    stateRef.current.frameIndex = 0;
    if (isPlaying) {
      void startLiveAudioFromFrame(0);
    }
  };

  const handleSeekFrame = (targetFrame: number) => {
    const f = ((targetFrame % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
    setFrameIndex(f);
    stateRef.current.frameIndex = f;
    if (isPlaying) {
      void startLiveAudioFromFrame(f);
    }
  };

  const handleUploadAudio = async (file: File) => {
    try {
      const { buffer, detection } = await analyzeAudioFileBpm(file);
      setAudioConfig((prev) => ({
        ...prev,
        customAudioBuffer: buffer,
        customAudioName: file.name,
        bpm: detection.bpm,
        offsetMs: detection.offsetMs,
      }));
      if (isPlaying) {
        void startLiveAudioFromFrame(frameIndex);
      }
    } catch (err) {
      setExportStatus({
        active: false,
        mode: null,
        progress: 0,
        message: '',
        error: err instanceof Error ? err.message : 'No se pudo decodificar el archivo de audio.',
      });
    }
  };

  const handleExportMp4 = async () => {
    const compositor = compositorRef.current;
    if (!compositor) return;
    setIsPlaying(false);
    stopLiveAudio();
    setExportStatus({
      active: true,
      mode: 'mp4',
      progress: 0,
      message: 'Iniciando exportación MP4...',
      error: null,
    });
    try {
      await exportMp4Video({
        compositor,
        machineId,
        themeId,
        userHandle,
        audioConfig,
        onProgress: (p, msg) =>
          setExportStatus({ active: true, mode: 'mp4', progress: p, message: msg, error: null }),
      });
      setExportStatus({
        active: false,
        mode: null,
        progress: 1,
        message: 'MP4 1080×1920 (60 FPS) descargado.',
        error: null,
      });
    } catch (err) {
      setExportStatus({
        active: false,
        mode: null,
        progress: 0,
        message: '',
        error: err instanceof Error ? err.message : 'Error durante la exportación MP4.',
      });
    }
  };

  const handleExportQaSheet = async () => {
    const compositor = compositorRef.current;
    if (!compositor) return;
    setIsPlaying(false);
    stopLiveAudio();
    setExportStatus({
      active: true,
      mode: 'qa',
      progress: 0,
      message: 'Generando hoja de contacto QA...',
      error: null,
    });
    try {
      await exportQaContactSheet({
        compositor,
        machineId,
        themeId,
        userHandle,
        onProgress: (p, msg) =>
          setExportStatus({ active: true, mode: 'qa', progress: p, message: msg, error: null }),
      });
      setExportStatus({
        active: false,
        mode: null,
        progress: 1,
        message: 'Hoja de contacto QA (64 beats) descargada.',
        error: null,
      });
    } catch (err) {
      setExportStatus({
        active: false,
        mode: null,
        progress: 0,
        message: '',
        error: err instanceof Error ? err.message : 'Error al generar la hoja QA.',
      });
    }
  };

  return (
    <main className="min-h-screen bg-[#0b0d13] px-4 py-6 text-slate-100 md:px-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-8 lg:flex-row lg:items-start">
        <ReelViewport
          displayCanvasRef={displayCanvasRef}
          frameState={frameState}
          machineId={machineId}
          themeId={themeId}
        />
        <StudioPanel
          machineId={machineId}
          onSelectMachine={handleSelectMachine}
          themeId={themeId}
          onSelectTheme={setThemeId}
          userHandle={userHandle}
          onChangeUserHandle={setUserHandle}
          isPlaying={isPlaying}
          onTogglePlay={handleTogglePlay}
          onRestart={handleRestart}
          frameIndex={frameIndex}
          onSeekFrame={handleSeekFrame}
          frameState={frameState}
          audioConfig={audioConfig}
          onUpdateAudioConfig={(patch) => setAudioConfig((prev) => ({ ...prev, ...patch }))}
          onUploadAudio={handleUploadAudio}
          onClearCustomAudio={() =>
            setAudioConfig((prev) => ({
              ...prev,
              customAudioBuffer: null,
              customAudioName: null,
              bpm: DEFAULT_BPM,
              offsetMs: 0,
            }))
          }
          exportStatus={exportStatus}
          onExportMp4={handleExportMp4}
          onExportQaSheet={handleExportQaSheet}
        />
      </div>
    </main>
  );
}
