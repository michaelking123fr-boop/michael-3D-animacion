export interface BeatDetectionResult {
  bpm: number;
  offsetMs: number;
  confidence: number;
}

/**
 * Pure deterministic BPM (115-130) & first-downbeat onset detector from mono PCM samples.
 */
export function detectBpmAndOffsetFromSamples(
  samples: Float32Array,
  sampleRate: number,
): BeatDetectionResult {
  const hopSamples = Math.max(1, Math.floor(sampleRate * 0.01)); // 10ms hops
  const maxSamples = Math.min(samples.length, sampleRate * 36); // analyze up to 36s
  const frameCount = Math.floor(maxSamples / hopSamples);

  if (frameCount < 200) {
    return { bpm: 120, offsetMs: 0, confidence: 0 };
  }

  // 1. Energy envelope & positive half-wave rectified onset flux
  const energy = new Float32Array(frameCount);
  for (let i = 0; i < frameCount; i++) {
    let sum = 0;
    const start = i * hopSamples;
    for (let j = 0; j < hopSamples; j++) {
      const s = samples[start + j];
      sum += s * s;
    }
    energy[i] = Math.sqrt(sum / hopSamples);
  }

  const onset = new Float32Array(frameCount);
  for (let i = 1; i < frameCount; i++) {
    const diff = energy[i] - energy[i - 1];
    onset[i] = diff > 0 ? diff : 0;
  }

  // 2. Comb-filter tempo score across 115..130 BPM (0.5 BPM resolution)
  const hopsPerSec = sampleRate / hopSamples;
  let bestBpm = 120;
  let bestScore = -1;
  let secondScore = -1;

  for (let bpm = 115; bpm <= 130; bpm += 0.5) {
    const beatPeriodHops = (60 / bpm) * hopsPerSec;
    let score = 0;
    // Test phase grid alignments (0..beatPeriodHops)
    const phaseSteps = Math.max(8, Math.round(beatPeriodHops));
    let maxPhaseScore = 0;
    for (let p = 0; p < phaseSteps; p++) {
      let phaseSum = 0;
      for (let pos = p; pos < frameCount; pos += beatPeriodHops) {
        const idx = Math.round(pos);
        if (idx < frameCount) phaseSum += onset[idx];
      }
      if (phaseSum > maxPhaseScore) maxPhaseScore = phaseSum;
    }
    score = maxPhaseScore;
    if (score > bestScore) {
      secondScore = bestScore;
      bestScore = score;
      bestBpm = bpm;
    } else if (score > secondScore) {
      secondScore = score;
    }
  }

  // 3. Find strongest downbeat onset t0 within the first beat period + first 2 seconds
  const beatHops = (60 / bestBpm) * hopsPerSec;
  const searchLimit = Math.min(frameCount, Math.round(beatHops * 2));
  let bestT0Hop = 0;
  let bestT0Val = -1;
  for (let i = 0; i < searchLimit; i++) {
    let gridScore = 0;
    for (let k = 0; k < 8; k++) {
      const idx = Math.round(i + k * beatHops);
      if (idx < frameCount) gridScore += onset[idx];
    }
    if (gridScore > bestT0Val) {
      bestT0Val = gridScore;
      bestT0Hop = i;
    }
  }

  const offsetMs = Math.round(((bestT0Hop % beatHops) / hopsPerSec) * 1000);
  const confidence = bestScore > 0 ? Math.min(1, (bestScore - secondScore * 0.8) / bestScore) : 0;

  return {
    bpm: bestBpm,
    offsetMs,
    confidence: Number(confidence.toFixed(2)),
  };
}

export async function analyzeAudioFileBpm(file: File): Promise<{
  buffer: AudioBuffer;
  detection: BeatDetectionResult;
}> {
  const arrayBuf = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuf);
    const mono = audioBuffer.getChannelData(0);
    const detection = detectBpmAndOffsetFromSamples(mono, audioBuffer.sampleRate);
    return { buffer: audioBuffer, detection };
  } finally {
    await ctx.close();
  }
}
