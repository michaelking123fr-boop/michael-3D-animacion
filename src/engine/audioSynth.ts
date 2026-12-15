import { hashInt } from './prng';
import { DEFAULT_BPM, TOTAL_BEATS, X2_TRIGGER_BEATS } from './timeline';
import { MachineId } from './types';

const SAMPLE_RATE = 48000;

function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = hashInt(i, 9091) * 2 - 1;
  }
  return buf;
}

function scheduleKick(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(155, time);
  osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
  gain.gain.setValueAtTime(0.68, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
  osc.connect(gain).connect(dest);
  osc.start(time);
  osc.stop(time + 0.26);
}

/**
 * 80s Synthwave Gated-Reverb Snare (punchy body + wide filtered noise tail)
 */
function scheduleGatedSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1850, time);
  bp.Q.value = 0.7;

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.32, time);
  nGain.gain.setValueAtTime(0.24, time + 0.08);
  nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
  noise.connect(bp).connect(nGain).connect(dest);
  noise.start(time);
  noise.stop(time + 0.26);

  const osc = ctx.createOscillator();
  const tGain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(225, time);
  osc.frequency.exponentialRampToValueAtTime(98, time + 0.09);
  tGain.gain.setValueAtTime(0.25, time);
  tGain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
  osc.connect(tGain).connect(dest);
  osc.start(time);
  osc.stop(time + 0.14);
}

function scheduleHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  accent: boolean,
): void {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7200;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(accent ? 0.12 : 0.055, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
  noise.connect(hp).connect(gain).connect(dest);
  noise.start(time);
  noise.stop(time + 0.055);
}

function scheduleSynthBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  dur: number,
): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * 1.006, time); // rich analog detune

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 2.4;
  lp.frequency.setValueAtTime(840, time);
  lp.frequency.exponentialRampToValueAtTime(220, time + dur * 0.9);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.18, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.95);

  osc1.connect(lp);
  osc2.connect(lp);
  lp.connect(gain).connect(dest);
  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur);
  osc2.stop(time + dur);
}

function schedulePadChord(
  ctx: BaseAudioContext,
  dest: AudioNode,
  chordFreqs: number[],
  time: number,
  dur: number,
): void {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1450, time);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.06, time + 0.12);
  gain.gain.setValueAtTime(0.055, time + dur * 0.72);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  lp.connect(gain).connect(dest);

  for (const f of chordFreqs) {
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(f * 0.997, time);
    o2.frequency.setValueAtTime(f * 1.003, time);
    o1.connect(lp);
    o2.connect(lp);
    o1.start(time);
    o2.start(time);
    o1.stop(time + dur + 0.02);
    o2.stop(time + dur + 0.02);
  }
}

function scheduleArpLead(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  dur: number,
): void {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'square';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * 0.998, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(3200, time);
  lp.frequency.exponentialRampToValueAtTime(1100, time + dur);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.085, time + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.92);

  osc1.connect(lp);
  osc2.connect(lp);
  lp.connect(gain).connect(dest);
  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur);
  osc2.stop(time + dur);
}

// Star SFX sit cleanly on top of music progression
const SFX_GAIN = 0.24;

function schedulePipSfx(ctx: BaseAudioContext, dest: AudioNode, time: number, pitch = 1040): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitch, time);
  gain.gain.setValueAtTime(SFX_GAIN, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.065);
  osc.connect(gain).connect(dest);
  osc.start(time);
  osc.stop(time + 0.075);
}

function scheduleX2ChirpSfx(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(480, time);
  osc.frequency.exponentialRampToValueAtTime(1440, time + 0.13);
  gain.gain.setValueAtTime(SFX_GAIN * 1.25, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
  osc.connect(gain).connect(dest);
  osc.start(time);
  osc.stop(time + 0.18);
}

function scheduleWhooshSfx(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  dur: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.6;
  bp.frequency.setValueAtTime(1400, time);
  bp.frequency.exponentialRampToValueAtTime(150, time + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(SFX_GAIN * 1.15, time + dur * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
  src.connect(bp).connect(gain).connect(dest);
  src.start(time);
  src.stop(time + dur + 0.02);
}

/**
 * Realistic pressurized Blow-Off Valve ¡PSSH! burst with double flutter flutter-tail
 */
function schedulePsshSfx(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(4200, time);
  bp.frequency.exponentialRampToValueAtTime(950, time + 0.56);
  bp.Q.value = 1.2;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(SFX_GAIN * 2.1, time + 0.015);
  gain.gain.exponentialRampToValueAtTime(SFX_GAIN * 0.65, time + 0.18);
  gain.gain.linearRampToValueAtTime(SFX_GAIN * 0.95, time + 0.24);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.58);

  src.connect(bp).connect(gain).connect(dest);
  src.start(time);
  src.stop(time + 0.6);
}

/**
 * Epic ascending Synthwave Riser across Bars 12-13 (beats 44..50)
 */
function scheduleRampRiserSfx(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  startTime: number,
  durSec: number,
): void {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(110, startTime);
  osc.frequency.exponentialRampToValueAtTime(880, startTime + durSec);

  // High-pitched turbocharger turbine whistle harmonic accelerating into Real Speed
  const whistle = ctx.createOscillator();
  whistle.type = 'sine';
  whistle.frequency.setValueAtTime(920, startTime);
  whistle.frequency.exponentialRampToValueAtTime(3400, startTime + durSec);
  const wGain = ctx.createGain();
  wGain.gain.setValueAtTime(0.001, startTime);
  wGain.gain.linearRampToValueAtTime(SFX_GAIN * 0.85, startTime + durSec * 0.94);
  wGain.gain.exponentialRampToValueAtTime(0.001, startTime + durSec);
  whistle.connect(wGain).connect(dest);
  whistle.start(startTime);
  whistle.stop(startTime + durSec + 0.02);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(320, startTime);
  lp.frequency.exponentialRampToValueAtTime(4600, startTime + durSec);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(0.001, startTime);
  oscGain.gain.linearRampToValueAtTime(SFX_GAIN * 1.15, startTime + durSec * 0.92);
  oscGain.gain.exponentialRampToValueAtTime(0.001, startTime + durSec);
  osc.connect(lp).connect(oscGain).connect(dest);
  osc.start(startTime);
  osc.stop(startTime + durSec + 0.02);

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.setValueAtTime(400, startTime);
  hp.frequency.exponentialRampToValueAtTime(5200, startTime + durSec);
  hp.Q.value = 1.8;
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.001, startTime);
  nGain.gain.linearRampToValueAtTime(SFX_GAIN * 1.1, startTime + durSec * 0.95);
  nGain.gain.exponentialRampToValueAtTime(0.001, startTime + durSec);
  noise.connect(hp).connect(nGain).connect(dest);
  noise.start(startTime);
  noise.stop(startTime + durSec + 0.02);
}

/**
 * Heavy Sub-Bass Impact Drop on Bar 13.3 (beat 50)
 */
function scheduleRealSpeedDropSfx(ctx: BaseAudioContext, dest: AudioNode, time: number): void {
  const sub = ctx.createOscillator();
  const sGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(160, time);
  sub.frequency.exponentialRampToValueAtTime(34, time + 0.55);
  sGain.gain.setValueAtTime(SFX_GAIN * 2.4, time);
  sGain.gain.exponentialRampToValueAtTime(0.001, time + 0.62);
  sub.connect(sGain).connect(dest);
  sub.start(time);
  sub.stop(time + 0.64);

  const punch = ctx.createOscillator();
  const pGain = ctx.createGain();
  punch.type = 'triangle';
  punch.frequency.setValueAtTime(320, time);
  punch.frequency.exponentialRampToValueAtTime(55, time + 0.16);
  pGain.gain.setValueAtTime(SFX_GAIN * 1.5, time);
  pGain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);
  punch.connect(pGain).connect(dest);
  punch.start(time);
  punch.stop(time + 0.2);
}

export async function renderSynthBuffers(
  machineId: MachineId,
  bpm = DEFAULT_BPM,
): Promise<{ musicBuffer: AudioBuffer; sfxBuffer: AudioBuffer }> {
  const beatSec = 60 / bpm;
  const durationSec = TOTAL_BEATS * beatSec;
  const length = Math.ceil(durationSec * SAMPLE_RATE);

  // 1. Epic 4-Bar Synthwave Music Track (Am -> F -> C -> G)
  const musicCtx = new OfflineAudioContext(2, length, SAMPLE_RATE);
  const musicNoise = createNoiseBuffer(musicCtx, 0.35);

  const bassRoots = [55.0, 43.65, 65.41, 49.0]; // A1, F1, C2, G1
  const padChords = [
    [220.0, 261.63, 329.63], // Am
    [174.61, 220.0, 261.63], // F
    [261.63, 329.63, 392.0], // C
    [196.0, 246.94, 293.66], // G
  ];
  const leadNotes = [
    440, 523.25, 659.25, 523.25, 587.33, 659.25, 523.25, 440,
    349.23, 440, 523.25, 440, 493.88, 523.25, 440, 392,
    523.25, 659.25, 783.99, 659.25, 659.25, 587.33, 523.25, 493.88,
    392, 493.88, 587.33, 659.25, 783.99, 659.25, 587.33, 493.88,
  ];

  for (let bar = 0; bar < TOTAL_BEATS / 4; bar++) {
    const chord = padChords[bar % 4];
    schedulePadChord(musicCtx, musicCtx.destination, chord, bar * 4 * beatSec, 4 * beatSec);
  }

  for (let beat = 0; beat < TOTAL_BEATS; beat++) {
    const t = beat * beatSec;
    const bar = Math.floor(beat / 4);
    const beatInBar = beat % 4;

    scheduleKick(musicCtx, musicCtx.destination, t);
    if (beatInBar === 1 || beatInBar === 3) {
      scheduleGatedSnare(musicCtx, musicCtx.destination, musicNoise, t);
    }

    const rootFreq = bassRoots[bar % 4];
    for (let sub = 0; sub < 4; sub++) {
      const subTime = t + (sub * beatSec) / 4;
      scheduleHat(musicCtx, musicCtx.destination, musicNoise, subTime, sub === 2);
      const octFreq = sub % 2 === 0 ? rootFreq : rootFreq * 2;
      scheduleSynthBass(musicCtx, musicCtx.destination, octFreq, subTime, beatSec / 4);
    }

    for (let eighth = 0; eighth < 2; eighth++) {
      const stepIdx = (beat % 16) * 2 + eighth;
      const note = leadNotes[stepIdx % leadNotes.length];
      if (note > 0) {
        scheduleArpLead(
          musicCtx,
          musicCtx.destination,
          note,
          t + (eighth * beatSec) / 2,
          beatSec * 0.42,
        );
      }
    }
  }

  const musicBuffer = await musicCtx.startRendering();

  // 2. Render Synced SFX Track
  const sfxCtx = new OfflineAudioContext(2, length, SAMPLE_RATE);
  const sfxNoise = createNoiseBuffer(sfxCtx, 3.5);

  // Slow-mo dive whoosh on Bar 2 (beat 4)
  scheduleWhooshSfx(sfxCtx, sfxCtx.destination, sfxNoise, 4 * beatSec, 3.6 * beatSec);

  // Label pip sounds on callout beats
  const pipBeats =
    machineId === 'turbo'
      ? [0, 8, 9, 10, 16, 17, 18, 24, 25, 32, 33, 36]
      : [0, 8, 10, 16, 28];
  for (const b of pipBeats) {
    schedulePipSfx(sfxCtx, sfxCtx.destination, b * beatSec, 980 + (b % 3) * 140);
  }

  // ¡x2 MÁS RÁPIDO! chirps
  for (const b of X2_TRIGGER_BEATS) {
    scheduleX2ChirpSfx(sfxCtx, sfxCtx.destination, b * beatSec);
  }

  // ¡PSSH! Blow-Off Valve burst at Bar 11.2 (beat 41)
  if (machineId === 'turbo') {
    schedulePsshSfx(sfxCtx, sfxCtx.destination, sfxNoise, 41 * beatSec);
  }

  // Ascending Ramp Riser across Bars 12-13 (beats 44..50)
  scheduleRampRiserSfx(sfxCtx, sfxCtx.destination, sfxNoise, 44 * beatSec, 6 * beatSec);

  // Heavy Sub-Bass Impact Drop at Bar 13.3 (beat 50)
  scheduleRealSpeedDropSfx(sfxCtx, sfxCtx.destination, 50 * beatSec);

  const sfxBuffer = await sfxCtx.startRendering();
  return { musicBuffer, sfxBuffer };
}

/**
 * Mixes enabled tracks (built-in Synthwave Music or Custom Audio + Synced SFX) into a single stereo AudioBuffer for MP4 export.
 */
export async function mixFinalAudioBuffer(params: {
  machineId: MachineId;
  bpm: number;
  offsetMs: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  customAudioBuffer: AudioBuffer | null;
}): Promise<AudioBuffer> {
  const durationSec = TOTAL_BEATS * (60 / DEFAULT_BPM); // 32.0s locked to 1920 frames @ 60fps
  const length = Math.ceil(durationSec * SAMPLE_RATE);
  const { musicBuffer, sfxBuffer } = await renderSynthBuffers(params.machineId, DEFAULT_BPM);

  const mixCtx = new OfflineAudioContext(2, length, SAMPLE_RATE);

  if (params.musicEnabled) {
    if (params.customAudioBuffer) {
      const src = mixCtx.createBufferSource();
      src.buffer = params.customAudioBuffer;
      src.playbackRate.value = DEFAULT_BPM / params.bpm;
      const startOffsetSec = Math.max(0, params.offsetMs / 1000);
      const gain = mixCtx.createGain();
      gain.gain.value = 0.85;
      src.connect(gain).connect(mixCtx.destination);
      src.start(0, startOffsetSec);
    } else {
      const mSrc = mixCtx.createBufferSource();
      mSrc.buffer = musicBuffer;
      const gain = mixCtx.createGain();
      gain.gain.value = 0.56;
      mSrc.connect(gain).connect(mixCtx.destination);
      mSrc.start(0);
    }
  }

  if (params.sfxEnabled) {
    const sSrc = mixCtx.createBufferSource();
    sSrc.buffer = sfxBuffer;
    sSrc.connect(mixCtx.destination);
    sSrc.start(0);
  }

  return mixCtx.startRendering();
}
