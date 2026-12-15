import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { mixFinalAudioBuffer } from './audioSynth';
import { INTERNAL_HEIGHT, INTERNAL_WIDTH, MASTER_HEIGHT, MASTER_WIDTH, PixelMachineCompositor } from './pixelRenderer';
import { BEATS_PER_BAR, FRAMES_PER_BEAT, TOTAL_BEATS, TOTAL_FRAMES } from './timeline';
import { AudioConfig, MachineId, ThemeId } from './types';
import { drawHdText } from './hdFont';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Generates an 8x8 PNG Contact Sheet of all 64 beats (one exact frame per beat)
 * at smooth 270x480 HD thumbnails per cell (2160x3840).
 */
export async function exportQaContactSheet(params: {
  compositor: PixelMachineCompositor;
  machineId: MachineId;
  themeId: ThemeId;
  userHandle: string;
  onProgress: (p: number, msg: string) => void;
}): Promise<void> {
  const cols = 8;
  const rows = 8;
  const sheet = document.createElement('canvas');
  sheet.width = cols * INTERNAL_WIDTH;
  sheet.height = rows * INTERNAL_HEIGHT;
  const ctx = sheet.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let beat = 0; beat < TOTAL_BEATS; beat++) {
    const frame = beat * FRAMES_PER_BEAT;
    params.compositor.renderFrame(frame, {
      machineId: params.machineId,
      themeId: params.themeId,
      userHandle: params.userHandle,
    });

    const gx = (beat % cols) * INTERNAL_WIDTH;
    const gy = Math.floor(beat / cols) * INTERNAL_HEIGHT;
    ctx.drawImage(
      params.compositor.masterCanvas,
      0,
      0,
      MASTER_WIDTH,
      MASTER_HEIGHT,
      gx,
      gy,
      INTERNAL_WIDTH,
      INTERNAL_HEIGHT,
    );

    const bar = Math.floor(beat / BEATS_PER_BAR) + 1;
    const bInBar = (beat % BEATS_PER_BAR) + 1;
    ctx.fillStyle = 'rgba(8, 12, 28, 0.85)';
    ctx.beginPath();
    ctx.roundRect(gx + 6, gy + 6, 72, 24, 5);
    ctx.fill();
    drawHdText(ctx, `C${bar}.${bInBar}`, gx + 14, gy + 9, {
      size: 16,
      role: 'hud',
      weight: 700,
      color: '#facc15',
    });

    if (beat % 4 === 0) {
      params.onProgress((beat + 1) / TOTAL_BEATS, `Generando hoja QA (${beat + 1}/64 beats)...`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  params.onProgress(1, 'Empaquetando PNG QA...');
  const blob = await new Promise<Blob | null>((resolve) => sheet.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No se pudo generar el archivo PNG de la hoja de contacto.');
  triggerDownload(blob, `qa-contact-sheet-${params.machineId}-${params.themeId.toLowerCase()}.png`);
}

async function selectSupportedH264Codec(): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const candidates = ['avc1.4d0032', 'avc1.42E028', 'avc1.42001E', 'avc1.640032'];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width: MASTER_WIDTH,
        height: MASTER_HEIGHT,
        bitrate: 10_000_000,
        framerate: 60,
      });
      if (support.supported) return codec;
    } catch {
      // continue probe
    }
  }
  return null;
}

/**
 * Deterministic 1080x1920 @ 60 FPS MP4 exporter via WebCodecs (VideoEncoder H.264 + AudioEncoder AAC) + mp4-muxer.
 */
export async function exportMp4Video(params: {
  compositor: PixelMachineCompositor;
  machineId: MachineId;
  themeId: ThemeId;
  userHandle: string;
  audioConfig: AudioConfig;
  onProgress: (p: number, msg: string) => void;
}): Promise<void> {
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error(
      'Este navegador no soporta WebCodecs (VideoEncoder/AudioEncoder). Usa Chrome o Edge actualizado para exportar MP4 sin pérdida, o descarga la Hoja de Contacto QA.',
    );
  }

  const videoCodec = await selectSupportedH264Codec();
  if (!videoCodec) {
    throw new Error(
      'No hay códec H.264 hardware/software disponible en WebCodecs para 1080×1920 en este entorno.',
    );
  }

  params.onProgress(0.02, 'Mezclando audio determinista (48 kHz)...');
  const mixedAudio = await mixFinalAudioBuffer({
    machineId: params.machineId,
    bpm: params.audioConfig.bpm,
    offsetMs: params.audioConfig.offsetMs,
    musicEnabled: params.audioConfig.musicEnabled,
    sfxEnabled: params.audioConfig.sfxEnabled,
    customAudioBuffer: params.audioConfig.customAudioBuffer,
  });

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width: MASTER_WIDTH,
      height: MASTER_HEIGHT,
    },
    audio: {
      codec: 'aac',
      numberOfChannels: 2,
      sampleRate: mixedAudio.sampleRate,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: videoCodec,
    width: MASTER_WIDTH,
    height: MASTER_HEIGHT,
    bitrate: 12_000_000,
    framerate: 60,
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  audioEncoder.configure({
    codec: 'mp4a.40.2',
    numberOfChannels: 2,
    sampleRate: mixedAudio.sampleRate,
    bitrate: 192_000,
  });

  // Encode stereo AudioBuffer in deterministic 1024-sample chunks
  const chunkFrames = 1024;
  const totalSamples = mixedAudio.length;
  const ch0 = mixedAudio.getChannelData(0);
  const ch1 = mixedAudio.getChannelData(1);

  for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
    if (encodeError) throw encodeError;
    const count = Math.min(chunkFrames, totalSamples - offset);
    const planar = new Float32Array(count * 2);
    planar.set(ch0.subarray(offset, offset + count), 0);
    planar.set(ch1.subarray(offset, offset + count), count);

    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate: mixedAudio.sampleRate,
      numberOfFrames: count,
      numberOfChannels: 2,
      timestamp: Math.round((offset / mixedAudio.sampleRate) * 1_000_000),
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();
  }

  // Deterministically render and encode frames 0 .. 1919
  const frameDurationUs = Math.round(1_000_000 / 60);
  for (let frame = 0; frame < TOTAL_FRAMES; frame++) {
    if (encodeError) throw encodeError;

    // Backpressure guard so encoder queue never bloats
    while (videoEncoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 4));
    }

    params.compositor.renderFrame(frame, {
      machineId: params.machineId,
      themeId: params.themeId,
      userHandle: params.userHandle,
    });

    const vf = new VideoFrame(params.compositor.masterCanvas, {
      timestamp: frame * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(vf, { keyFrame: frame % 60 === 0 });
    vf.close();

    if (frame % 15 === 0 || frame === TOTAL_FRAMES - 1) {
      const pct = 0.05 + (frame / TOTAL_FRAMES) * 0.92;
      params.onProgress(pct, `Codificando MP4 1080×1920 (${frame + 1}/${TOTAL_FRAMES} cuadros)...`);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  params.onProgress(0.98, 'Finalizando contenedor MP4...');
  await videoEncoder.flush();
  await audioEncoder.flush();
  videoEncoder.close();
  audioEncoder.close();
  muxer.finalize();

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  triggerDownload(blob, `${params.machineId}-${params.themeId.toLowerCase()}-1080x1920-60fps.mp4`);
  params.onProgress(1, 'MP4 exportado correctamente.');
}
