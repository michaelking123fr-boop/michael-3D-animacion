import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOTAL_FRAMES,
  FRAMES_PER_BEAT,
  getMachineTimeTable,
  getTurboFrameState,
  getTurboSpeedDenomAtBeat,
} from './timeline';

test('exact mathematical ladder 150 * 2^10 = 153600 RPM', () => {
  assert.equal(getTurboFrameState(0).rpm, 153600);
  assert.equal(getTurboFrameState(0).isRealSpeed, true);

  // Bar 3 (beat 8 -> 1/1024 -> 150 RPM)
  const cap1 = getTurboFrameState(8 * FRAMES_PER_BEAT);
  assert.equal(cap1.speedDenom, 1024);
  assert.equal(cap1.rpm, 150);
  assert.equal(cap1.motionBlurAmount, 0);
  assert.equal(cap1.chapterNumber, 1);

  // Bar 5 (beat 16 -> 1/512 -> 300 RPM + x2 event)
  const cap2 = getTurboFrameState(16 * FRAMES_PER_BEAT);
  assert.equal(cap2.speedDenom, 512);
  assert.equal(cap2.rpm, 300);
  assert.equal(cap2.x2Event.active, true);
  assert.equal(cap2.x2Event.flashBadge, true);

  // Bar 7 (beat 24 -> 1/256 -> 600 RPM)
  assert.equal(getTurboFrameState(24 * FRAMES_PER_BEAT).rpm, 600);

  // Bar 9 (beat 32 -> 1/128 -> 1200 RPM)
  assert.equal(getTurboFrameState(32 * FRAMES_PER_BEAT).rpm, 1200);

  // Bar 10 (beat 36 -> 1/64 -> 2400 RPM)
  assert.equal(getTurboFrameState(36 * FRAMES_PER_BEAT).rpm, 2400);

  // Bar 11 (beat 40 -> 1/32 -> 4800 RPM)
  assert.equal(getTurboFrameState(40 * FRAMES_PER_BEAT).rpm, 4800);

  // Bar 12.1 (beat 44 -> 1/16 -> 9600 RPM)
  assert.equal(getTurboFrameState(44 * FRAMES_PER_BEAT).rpm, 9600);

  // Bar 12.3 (beat 46 -> 1/8 -> 19200 RPM)
  assert.equal(getTurboFrameState(46 * FRAMES_PER_BEAT).rpm, 19200);

  // Bar 13.1 (beat 48 -> 1/4 -> 38400 RPM)
  assert.equal(getTurboFrameState(48 * FRAMES_PER_BEAT).rpm, 38400);

  // Bar 13.2 (beat 49 -> 1/2 -> 76800 RPM)
  assert.equal(getTurboFrameState(49 * FRAMES_PER_BEAT).rpm, 76800);

  // Bar 13.3 (beat 50, frame 1500 -> Real Speed 153600 + 2-frame white flash)
  const realReturn0 = getTurboFrameState(1500);
  const realReturn1 = getTurboFrameState(1501);
  const realReturn2 = getTurboFrameState(1502);
  assert.equal(realReturn0.rpm, 153600);
  assert.equal(realReturn0.whiteFlash, true);
  assert.equal(realReturn1.whiteFlash, true);
  assert.equal(realReturn2.whiteFlash, false);
  assert.equal(realReturn0.realSpeedStamp, true);
});

test('blow-off valve opens at Bar 11.2 (beat 41)', () => {
  const pre = getTurboFrameState(40.5 * FRAMES_PER_BEAT);
  const open = getTurboFrameState(41.5 * FRAMES_PER_BEAT);
  assert.equal(pre.blowOffOpen, 0);
  assert.ok(open.blowOffOpen > 0.8);
  assert.equal(open.comicSticker?.text, '¡PSSH!');
});

test('perfect seamless loop between frame 1919 and frame 0', () => {
  const f0 = getTurboFrameState(0);
  const fLast = getTurboFrameState(TOTAL_FRAMES - 1);
  assert.deepEqual(f0.cameraPos, fLast.cameraPos);
  assert.deepEqual(f0.cameraLookAt, fLast.cameraLookAt);
  assert.equal(f0.carVisible, fLast.carVisible);
  assert.equal(f0.skyDarkness, fLast.skyDarkness);

  // Check integrated phase wrap
  const table = getMachineTimeTable('turbo');
  const nextStep = table.speedFactors[TOTAL_FRAMES - 1] * (table.phases[1] - table.phases[0]);
  const endPhase = (table.phases[TOTAL_FRAMES - 1] + nextStep) % (Math.PI * 2);
  assert.ok(endPhase < 1e-4 || Math.abs(endPhase - Math.PI * 2) < 1e-4);
});

test('slow-mo dive hits every required denominator in bar 2', () => {
  const expected = [2, 4, 8, 16, 32, 64, 256, 1024];
  expected.forEach((denom, idx) => {
    const beat = 4 + idx * 0.5 + 0.1;
    assert.equal(getTurboSpeedDenomAtBeat(beat), denom);
  });
});

test('determinism: identical outputs across repeated calls', () => {
  const a = getTurboFrameState(777);
  const b = getTurboFrameState(777);
  assert.deepEqual(a, b);
});

test('bars 3-13 use clean studio darkness and zero car overlap, bar 14 exits cleanly before car appears', () => {
  // Bar 2.3 (beat 6.0) already reaches full dark studio overview with zero car
  const bar23 = getTurboFrameState(6 * FRAMES_PER_BEAT);
  assert.equal(bar23.skyDarkness, 1);
  assert.equal(bar23.carVisible, false);
  assert.equal(bar23.turboVisible, true);
  assert.equal(bar23.turboScale, 0.86);

  for (let beat = 8; beat < 52; beat++) {
    const s = getTurboFrameState(beat * FRAMES_PER_BEAT);
    assert.equal(s.skyDarkness, 1);
    assert.equal(s.carVisible, false);
    assert.equal(s.turboVisible, true);
  }
  // Bar 14.3 (beat 54.1) turbo is gone before solid car enters, and opaque by 54.4
  const bar14Exit = getTurboFrameState(Math.round(54.1 * FRAMES_PER_BEAT));
  assert.equal(bar14Exit.turboVisible, false);
  assert.equal(bar14Exit.carVisible, true);
  const bar14Solid = getTurboFrameState(Math.round(54.4 * FRAMES_PER_BEAT));
  assert.equal(bar14Solid.carOpacity, 1);
});

test('x2 ¡MÁS RÁPIDO! flashBadge persists for full 21 frames (0.35s) on all speed-up triggers', () => {
  const triggers = [16, 24, 32, 36, 40, 44, 46, 48, 49];
  for (const beat of triggers) {
    const start = beat * FRAMES_PER_BEAT;
    assert.equal(getTurboFrameState(start).x2Event.flashBadge, true);
    assert.equal(getTurboFrameState(start + 20).x2Event.flashBadge, true);
    assert.equal(getTurboFrameState(start + 21).x2Event.active, false);
  }
});
