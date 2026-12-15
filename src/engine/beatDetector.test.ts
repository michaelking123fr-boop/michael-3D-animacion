import test from 'node:test';
import assert from 'node:assert/strict';
import { detectBpmAndOffsetFromSamples } from './beatDetector';

test('detectBpmAndOffsetFromSamples accurately detects 124 BPM impulse train', () => {
  const sr = 22050;
  const dur = 12;
  const samples = new Float32Array(sr * dur);
  const beatPeriodSec = 60 / 124;
  const offsetSec = 0.15;

  for (let t = offsetSec; t < dur - 0.1; t += beatPeriodSec) {
    const start = Math.floor(t * sr);
    for (let i = 0; i < 600 && start + i < samples.length; i++) {
      samples[start + i] = Math.exp(-i / 120) * Math.sin(i * 0.25);
    }
  }

  const res = detectBpmAndOffsetFromSamples(samples, sr);
  assert.ok(Math.abs(res.bpm - 124) <= 1.0, `Expected ~124 BPM, got ${res.bpm}`);
  assert.ok(Math.abs(res.offsetMs - 150) <= 35, `Expected ~150ms offset, got ${res.offsetMs}`);
});
