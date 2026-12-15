import { FrameState, MachineId, MachineMeta, Vec3Tuple, X2EventState } from './types';

export const FPS = 60;
export const DEFAULT_BPM = 120;
export const TOTAL_BARS = 16;
export const BEATS_PER_BAR = 4;
export const TOTAL_BEATS = TOTAL_BARS * BEATS_PER_BAR; // 64
export const FRAMES_PER_BEAT = (FPS * 60) / DEFAULT_BPM; // 30
export const TOTAL_FRAMES = TOTAL_BEATS * FRAMES_PER_BEAT; // 1920 (32.0s)

export const MACHINE_CATALOG: Record<MachineId, MachineMeta> = {
  turbo: {
    id: 'turbo',
    name: 'El Turbo (153.600 RPM)',
    subtitle: 'Turbocompresor automotriz · 16 compases · Loop 32 s',
    defaultTheme: 'SYNTHWAVE',
    maxRpm: 153600,
    totalBars: TOTAL_BARS,
    beatsPerBar: BEATS_PER_BAR,
    defaultBpm: DEFAULT_BPM,
    fps: FPS,
    totalFrames: TOTAL_FRAMES,
  },
  taladro: {
    id: 'taladro',
    name: 'Taladro 18V (15.360 RPM)',
    subtitle: 'Motor DC sin escobillas y tren planetario · Loop 32 s',
    defaultTheme: 'WORKSHOP',
    maxRpm: 15360,
    totalBars: TOTAL_BARS,
    beatsPerBar: BEATS_PER_BAR,
    defaultBpm: DEFAULT_BPM,
    fps: FPS,
    totalFrames: TOTAL_FRAMES,
  },
};

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return a + (b - a) * c;
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  const s = smoothstep(t);
  return {
    x: lerp(a.x, b.x, s),
    y: lerp(a.y, b.y, s),
    z: lerp(a.z, b.z, s),
  };
}

// Exact beat triggers for ¡x2 MÁS RÁPIDO! (0-indexed globalBeat)
export const X2_TRIGGER_BEATS = [16, 24, 32, 36, 40, 44, 46, 48, 49];

export function getTurboSpeedDenomAtBeat(globalBeat: number): number {
  // Bar 1: Real Speed (1x)
  if (globalBeat < 4) return 1;
  // Bar 2 (beats 4..8): Slow-mo dive every half beat: 2 -> 4 -> 8 -> 16 -> 32 -> 64 -> 256 -> 1024
  if (globalBeat < 4.5) return 2;
  if (globalBeat < 5.0) return 4;
  if (globalBeat < 5.5) return 8;
  if (globalBeat < 6.0) return 16;
  if (globalBeat < 6.5) return 32;
  if (globalBeat < 7.0) return 64;
  if (globalBeat < 7.5) return 256;
  if (globalBeat < 16) return 1024; // Bars 3-4
  if (globalBeat < 24) return 512;  // Bars 5-6
  if (globalBeat < 32) return 256;  // Bars 7-8
  if (globalBeat < 36) return 128;  // Bar 9
  if (globalBeat < 40) return 64;   // Bar 10
  if (globalBeat < 44) return 32;   // Bar 11
  if (globalBeat < 46) return 16;   // Bar 12.1-12.2
  if (globalBeat < 48) return 8;    // Bar 12.3-12.4
  if (globalBeat < 49) return 4;    // Bar 13.1
  if (globalBeat < 50) return 2;    // Bar 13.2
  return 1;                         // Bar 13.3..16 -> Real Speed 1x
}

export interface MachineTimeTable {
  speedFactors: Float64Array;
  phases: Float64Array;
  roadOffsets: Float64Array;
  totalLoops: number;
}

const timeTableCache = new Map<MachineId, MachineTimeTable>();

export function getMachineTimeTable(machineId: MachineId): MachineTimeTable {
  const existing = timeTableCache.get(machineId);
  if (existing) return existing;

  const speedFactors = new Float64Array(TOTAL_FRAMES);
  const phases = new Float64Array(TOTAL_FRAMES);
  const roadOffsets = new Float64Array(TOTAL_FRAMES);

  let rawSum = 0;
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    const gb = f / FRAMES_PER_BEAT;
    const denom = getTurboSpeedDenomAtBeat(gb);
    const sf = 1 / denom;
    speedFactors[f] = sf;
    rawSum += sf;
  }

  const desiredCycles = Math.max(1, Math.round(rawSum * 0.4));
  const phaseStepPerUnit = (desiredCycles * Math.PI * 2) / rawSum;
  const roadCycles = Math.max(1, Math.round(rawSum * 0.08));
  const roadStepPerUnit = roadCycles / rawSum;

  let accPhase = 0;
  let accRoad = 0;
  for (let f = 0; f < TOTAL_FRAMES; f++) {
    phases[f] = accPhase;
    roadOffsets[f] = accRoad % 1;
    accPhase += speedFactors[f] * phaseStepPerUnit;
    accRoad += speedFactors[f] * roadStepPerUnit;
  }

  const table: MachineTimeTable = {
    speedFactors,
    phases,
    roadOffsets,
    totalLoops: desiredCycles,
  };
  timeTableCache.set(machineId, table);
  return table;
}

function evaluateX2Event(frameIndex: number): X2EventState {
  const durationFrames = 21; // exact 0.35s @ 60 FPS
  for (const triggerBeat of X2_TRIGGER_BEATS) {
    const startFrame = triggerBeat * FRAMES_PER_BEAT;
    const delta = frameIndex - startFrame;
    if (delta >= 0 && delta < durationFrames) {
      const progress = delta / durationFrames;
      const stickerScale =
        progress < 0.3
          ? lerp(0.45, 1.38, progress / 0.3)
          : lerp(1.38, 1.0, (progress - 0.3) / 0.7);
      return {
        active: true,
        progress,
        flashBadge: true, // bright gold/white ¡x2 MÁS RÁPIDO! badge for full 0.35s (21 frames)
        ringRadius: 54 + progress * 480, // expanding white ring centered on turbo
        ringAlpha: 1 - progress,
        stickerScale,
        labelText: '¡x2 MÁS RÁPIDO!',
      };
    }
  }
  return {
    active: false,
    progress: 0,
    flashBadge: false,
    ringRadius: 0,
    ringAlpha: 0,
    stickerScale: 0,
    labelText: '',
  };
}

function getProgressSteps(globalBeat: number): number {
  if (globalBeat < 4) return 6;
  if (globalBeat < 16) return 1;
  if (globalBeat < 24) return 2;
  if (globalBeat < 32) return 3;
  if (globalBeat < 40) return 4;
  if (globalBeat < 48) return 5;
  return 6;
}

// Camera waypoints calibrated so the ENTIRE car & turbo fit cleanly in 9:16 (1080x1920)
// Frame 0 === Frame 1919..1920 exact loop match
const CAM_CAR_HERO: Vec3Tuple = { x: 4.75, y: 2.42, z: 12.1 };
const LOOK_CAR_HERO: Vec3Tuple = { x: -0.1, y: 0.78, z: 0.0 };

const CAM_HOOD_ZOOM: Vec3Tuple = { x: 1.55, y: 1.32, z: 4.2 };
const LOOK_HOOD_ZOOM: Vec3Tuple = { x: 0.68, y: 0.72, z: 0.1 };

const CAM_TURBO_OVERVIEW: Vec3Tuple = { x: 0.0, y: 0.14, z: 10.2 };
const LOOK_TURBO_OVERVIEW: Vec3Tuple = { x: 0.0, y: -0.1, z: 0.0 };

const CAM_HOT_SIDE: Vec3Tuple = { x: -1.95, y: 0.32, z: 4.9 };
const LOOK_HOT_SIDE: Vec3Tuple = { x: -1.02, y: 0.12, z: 0.0 };

const CAM_COLD_SIDE: Vec3Tuple = { x: 1.95, y: 0.32, z: 4.9 };
const LOOK_COLD_SIDE: Vec3Tuple = { x: 0.96, y: 0.12, z: 0.0 };

const CAM_CHRA_ZOOM: Vec3Tuple = { x: 0.0, y: 0.25, z: 3.9 };
const LOOK_CHRA_ZOOM: Vec3Tuple = { x: 0.0, y: 0.12, z: 0.0 };

const CAM_INTERCOOLER: Vec3Tuple = { x: 0.42, y: -0.78, z: 5.2 };
const LOOK_INTERCOOLER: Vec3Tuple = { x: 0.42, y: -1.04, z: 0.0 };

const CAM_BLOWOFF: Vec3Tuple = { x: 1.02, y: 1.15, z: 4.4 };
const LOOK_BLOWOFF: Vec3Tuple = { x: 1.04, y: 0.9, z: 0.0 };

export function getTurboFrameState(frameIndex: number, bpm = DEFAULT_BPM): FrameState {
  const clampedFrame = ((frameIndex % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
  const globalBeat = clampedFrame / FRAMES_PER_BEAT;
  const bar = Math.floor(globalBeat / BEATS_PER_BAR) + 1;
  const beatInBar = Math.floor(globalBeat % BEATS_PER_BAR) + 1;
  const timeSec = (clampedFrame / FPS) * (DEFAULT_BPM / bpm);

  const table = getMachineTimeTable('turbo');
  const speedFactor = table.speedFactors[clampedFrame];
  const speedDenom = getTurboSpeedDenomAtBeat(globalBeat);
  const isRealSpeed = speedDenom === 1;
  const rpm = Math.round(153600 / speedDenom);
  const ledCount = Math.max(1, Math.min(16, Math.round(16 - Math.log2(speedDenom) * 1.45)));
  const progressSteps = getProgressSteps(globalBeat);
  const motionBlurAmount = speedDenom >= 64 ? 0 : Math.min(1, (1 / speedDenom) * 1.15);

  const x2Event = evaluateX2Event(clampedFrame);
  // Flash white on 13.3 for EXACTLY 2 frames (0.033s)
  const whiteFlash = clampedFrame === 1500 || clampedFrame === 1501;

  // Sky darkness: 0 in bar 1 & bars 15-16, 1 in slow-mo bars 2.3..14.1 (zero highway lines in bars 3..13!)
  let skyDarkness = 1;
  if (globalBeat < 4) skyDarkness = 0;
  else if (globalBeat < 5.6) skyDarkness = smoothstep((globalBeat - 4) / 1.6);
  else if (globalBeat < 53.5) skyDarkness = 1;
  else if (globalBeat < 55.6) skyDarkness = 1 - smoothstep((globalBeat - 53.5) / 2.1);
  else skyDarkness = 0;

  let carVisible = false;
  let carOpacity = 0;
  let carHoodTransparent = 0;
  let turboVisible = true;
  let turboOpacity = 1;
  let turboScale = 0.86;
  let turboOffset: Vec3Tuple = { x: 0, y: 0, z: 0 };
  let xrayAmount = 0;
  let cutawayAmount = 0;
  let cameraPos = CAM_TURBO_OVERVIEW;
  let cameraLookAt = LOOK_TURBO_OVERVIEW;
  let cameraFov = 41;
  const carPositionZ = 0;
  let kmh: number | null = null;

  if (globalBeat < 4) {
    // Bar 1: Hero car on Synthwave highway
    carVisible = true;
    carOpacity = 1;
    carHoodTransparent = 0;
    turboVisible = false;
    turboOpacity = 0;
    kmh = 200;
    cameraPos = CAM_CAR_HERO;
    cameraLookAt = LOOK_CAR_HERO;
    cameraFov = 38;
  } else if (globalBeat < 8) {
    // Bar 2: Zoom smoothly into hood -> hood turns transparent -> reveal turbo -> fade car/road before 2.3 studio overview
    const t = (globalBeat - 4) / 4;
    carVisible = t < 0.48;
    carHoodTransparent = smoothstep(t / 0.22);
    carOpacity = t < 0.24 ? 1 : 1 - smoothstep((t - 0.24) / 0.22);

    turboVisible = t >= 0.08;
    turboOpacity = smoothstep((t - 0.08) / 0.2);
    turboScale = lerp(0.28, 0.86, smoothstep((t - 0.12) / 0.34));
    turboOffset = lerpVec3({ x: 0.72, y: 0.68, z: 0.12 }, { x: 0, y: 0, z: 0 }, (t - 0.14) / 0.32);

    xrayAmount = smoothstep((t - 0.24) / 0.38);
    cutawayAmount = smoothstep((t - 0.55) / 0.45);

    if (t < 0.28) {
      const u = t / 0.28;
      cameraPos = lerpVec3(CAM_CAR_HERO, CAM_HOOD_ZOOM, u);
      cameraLookAt = lerpVec3(LOOK_CAR_HERO, LOOK_HOOD_ZOOM, u);
      cameraFov = lerp(38, 39, u);
    } else if (t < 0.50) {
      // Pull out cleanly to full unclipped turbo overview right at Bar 2.3 (t=0.50)
      const u = (t - 0.28) / 0.22;
      cameraPos = lerpVec3(CAM_HOOD_ZOOM, CAM_TURBO_OVERVIEW, u);
      cameraLookAt = lerpVec3(LOOK_HOOD_ZOOM, LOOK_TURBO_OVERVIEW, u);
      cameraFov = lerp(39, 41, u);
    } else if (t < 0.76) {
      // Hold full unclipped turbo overview through 2.3-2.4 (VAMOS A FRENARLO)
      cameraPos = CAM_TURBO_OVERVIEW;
      cameraLookAt = LOOK_TURBO_OVERVIEW;
      cameraFov = 41;
    } else {
      const u = (t - 0.76) / 0.24;
      cameraPos = lerpVec3(CAM_TURBO_OVERVIEW, CAM_HOT_SIDE, u);
      cameraLookAt = lerpVec3(LOOK_TURBO_OVERVIEW, LOOK_HOT_SIDE, u);
      cameraFov = lerp(41, 38, u);
    }
  } else if (globalBeat < 16) {
    // Bars 3-4: Cap 1 Hot Turbine Cutaway
    const t = (globalBeat - 8) / 8;
    xrayAmount = 0.85;
    cutawayAmount = 1.0;
    cameraPos = {
      x: CAM_HOT_SIDE.x + Math.sin(t * Math.PI) * 0.2,
      y: CAM_HOT_SIDE.y + Math.cos(t * Math.PI) * 0.08,
      z: CAM_HOT_SIDE.z,
    };
    cameraLookAt = LOOK_HOT_SIDE;
    cameraFov = 38;
  } else if (globalBeat < 24) {
    // Bars 5-6: Cap 2 Orbit to Cold Compressor
    const t = (globalBeat - 16) / 8;
    xrayAmount = 0.9;
    cutawayAmount = 0.9;
    cameraPos = lerpVec3(CAM_HOT_SIDE, CAM_COLD_SIDE, Math.min(1, t * 1.6));
    cameraLookAt = lerpVec3(LOOK_HOT_SIDE, LOOK_COLD_SIDE, Math.min(1, t * 1.6));
    cameraFov = 38;
  } else if (globalBeat < 32) {
    // Bars 7-8: Cap 3 CHRA Oil & Bearings Zoom
    const t = (globalBeat - 24) / 8;
    xrayAmount = 0.95;
    cutawayAmount = 1.0;
    cameraPos = lerpVec3(CAM_COLD_SIDE, CAM_CHRA_ZOOM, Math.min(1, t * 1.8));
    cameraLookAt = lerpVec3(LOOK_COLD_SIDE, LOOK_CHRA_ZOOM, Math.min(1, t * 1.8));
    cameraFov = 37;
  } else if (globalBeat < 36) {
    // Bar 9: Cap 4 Intercooler Pan
    const t = (globalBeat - 32) / 4;
    xrayAmount = 0.72;
    cutawayAmount = 0.65;
    cameraPos = lerpVec3(CAM_CHRA_ZOOM, CAM_INTERCOOLER, Math.min(1, t * 3.0 + 0.35));
    cameraLookAt = lerpVec3(LOOK_CHRA_ZOOM, LOOK_INTERCOOLER, Math.min(1, t * 3.0 + 0.35));
    cameraFov = 39;
  } else if (globalBeat < 40) {
    // Bar 10: TODO JUNTO 100% full width framed inside 9:16
    const t = (globalBeat - 36) / 4;
    xrayAmount = 1.0;
    cutawayAmount = 0.85;
    const todoCam: Vec3Tuple = { x: 0.02, y: 0.08, z: 10.2 };
    const todoLook: Vec3Tuple = { x: 0.0, y: -0.14, z: 0.0 };
    cameraPos = lerpVec3(CAM_INTERCOOLER, todoCam, Math.min(1, t * 2.6 + 0.35));
    cameraLookAt = lerpVec3(LOOK_INTERCOOLER, todoLook, Math.min(1, t * 2.6 + 0.35));
    cameraFov = 41;
  } else if (globalBeat < 44) {
    // Bar 11: Blow-off valve climax
    const t = (globalBeat - 40) / 4;
    xrayAmount = 0.85;
    cutawayAmount = 0.65;
    cameraPos = lerpVec3({ x: 0.02, y: 0.08, z: 10.2 }, CAM_BLOWOFF, Math.min(1, t * 2.4));
    cameraLookAt = lerpVec3({ x: 0.0, y: -0.14, z: 0.0 }, LOOK_BLOWOFF, Math.min(1, t * 2.4));
    cameraFov = 37;
  } else if (globalBeat < 52) {
    // Bars 12-13: Dynamic Ramp with full-width framing (both volutes 100% visible with side margins)
    const t = (globalBeat - 44) / 8;
    xrayAmount = lerp(0.85, 0.42, t);
    cutawayAmount = lerp(0.65, 0.28, t);
    const rampStart: Vec3Tuple = { x: 0.0, y: 0.15, z: 10.2 };
    const rampEnd: Vec3Tuple = { x: 0.0, y: 0.12, z: 9.7 };
    cameraPos = lerpVec3(CAM_BLOWOFF, lerpVec3(rampStart, rampEnd, t), Math.min(1, t * 3.0 + 0.25));
    cameraLookAt = lerpVec3(LOOK_BLOWOFF, LOOK_TURBO_OVERVIEW, Math.min(1, t * 3.0 + 0.25));
    cameraFov = lerp(39, 41, smoothstep(t));
  } else if (globalBeat < 56) {
    // Bar 14: 14.1-14.2 full turbo shrinks & fades cleanly into hood BEFORE solid car appears at 14.3
    const t = (globalBeat - 52) / 4;
    const turboEndZ = 9.9;
    turboVisible = t < 0.46;
    turboOpacity = t < 0.18 ? 1 : 1 - smoothstep((t - 0.18) / 0.26);
    turboScale = lerp(0.86, 0.26, smoothstep((t - 0.16) / 0.28));
    turboOffset = lerpVec3({ x: 0, y: 0, z: 0 }, { x: 0.72, y: 0.68, z: 0.12 }, (t - 0.16) / 0.28);

    carVisible = t >= 0.50;
    carOpacity = t >= 0.50 ? smoothstep((t - 0.50) / 0.08) : 0;
    carHoodTransparent = 0;

    xrayAmount = lerp(0.42, 0, Math.min(1, t * 2));
    cutawayAmount = lerp(0.28, 0, Math.min(1, t * 2));
    kmh = t > 0.54 ? Math.round(lerp(175, 200, (t - 0.54) / 0.46)) : null;

    if (t < 0.45) {
      const u = t / 0.45;
      cameraPos = lerpVec3({ x: 0.0, y: 0.12, z: 9.7 }, { x: 0.18, y: 0.24, z: turboEndZ }, u);
      cameraLookAt = LOOK_TURBO_OVERVIEW;
      cameraFov = 41;
    } else {
      const u = (t - 0.45) / 0.55;
      cameraPos = lerpVec3({ x: 0.18, y: 0.24, z: turboEndZ }, CAM_CAR_HERO, u);
      cameraLookAt = lerpVec3(LOOK_TURBO_OVERVIEW, LOOK_CAR_HERO, u);
      cameraFov = lerp(41, 38, smoothstep(u));
    }
  } else {
    // Bars 15-16: Exact Loop Match with Frame 0
    carVisible = true;
    carOpacity = 1;
    carHoodTransparent = 0;
    turboVisible = false;
    turboOpacity = 0;
    kmh = 200;
    cameraPos = CAM_CAR_HERO;
    cameraLookAt = LOOK_CAR_HERO;
    cameraFov = 38;
  }

  let titleLines: string[] = [];
  let titleHighlightWord: string | undefined;
  let titleVisibleChars = 999;
  let subtitleText = '';
  let chapterNumber: number | null = null;
  let chips: string[] = [];
  let activeChipIndex = -1;
  let responseBanner: string | null = null;
  let boostBar: number | null = null;
  let boostBarPlacement: 'top-left' | 'bottom-left' = 'bottom-left';
  let comicSticker: FrameState['comicSticker'] = null;
  let realSpeedStamp = false;
  const callouts: FrameState['callouts'] = [];

  if (globalBeat < 4) {
    titleLines = ['¿CÓMO FUNCIONA', 'UN TURBO?'];
    titleHighlightWord = 'TURBO?';
    titleVisibleChars = 999;
    subtitleText = '153.600 RPM: 10× MÁS QUE UN F1';
    callouts.push({
      id: 'car-hood',
      label: 'EL TURBO: AIRE A PRESIÓN',
      worldPos: { x: 0.88, y: 0.92, z: 0.35 },
      anchorOffset: { x: 540, y: 610 },
      accent: 'yellow',
    });
  } else if (globalBeat < 8) {
    if (globalBeat < 6) {
      titleLines = ['DEMASIADO RÁPIDO'];
      titleHighlightWord = 'RÁPIDO';
    } else {
      titleLines = ['VAMOS A FRENARLO'];
      titleHighlightWord = 'FRENARLO';
    }
  } else if (globalBeat < 16) {
    chapterNumber = 1;
    titleLines = ['¿QUÉ LO EMPUJA?'];
    titleHighlightWord = 'EMPUJA?';
    chips = ['ESCAPE', 'COMPRESOR', 'EJE', 'BOOST'];
    activeChipIndex = 0;
    if (globalBeat >= 8) {
      callouts.push({
        id: 'gases',
        label: 'GASES 900 °C',
        worldPos: { x: -1.85, y: -0.75, z: 0.0 },
        anchorOffset: { x: 260, y: 1320 },
        accent: 'orange',
        tabColor: '#f97316',
      });
    }
    if (globalBeat >= 9) {
      callouts.push({
        id: 'caracola',
        label: 'CARACOLA',
        worldPos: { x: -1.25, y: 0.72, z: 0.2 },
        anchorOffset: { x: 270, y: 660 },
        accent: 'orange',
        tabColor: '#c85a32',
      });
    }
    if (globalBeat >= 10) {
      callouts.push({
        id: 'turbina',
        label: 'TURBINA',
        worldPos: { x: -1.05, y: 0.08, z: 0.3 },
        anchorOffset: { x: 780, y: 960 },
        accent: 'yellow',
        tabColor: '#facc15',
      });
    }
    if (globalBeat >= 12) {
      responseBanner = 'EL ESCAPE GIRA LA TURBINA';
    }
  } else if (globalBeat < 24) {
    chapterNumber = 2;
    titleLines = ['¿CÓMO METE AIRE?'];
    titleHighlightWord = 'AIRE?';
    chips = ['ESCAPE', 'COMPRESOR', 'EJE', 'BOOST'];
    activeChipIndex = 1;
    if (globalBeat >= 16) {
      callouts.push({
        id: 'eje',
        label: 'EJE CENTRAL',
        worldPos: { x: 0.0, y: 0.12, z: 0.2 },
        anchorOffset: { x: 260, y: 860 },
        accent: 'yellow',
        tabColor: '#facc15',
      });
    }
    if (globalBeat >= 17) {
      callouts.push({
        id: 'compresor',
        label: 'COMPRESOR',
        worldPos: { x: 1.05, y: 0.38, z: 0.25 },
        anchorOffset: { x: 760, y: 680 },
        accent: 'cyan',
        tabColor: '#38bdf8',
      });
    }
    if (globalBeat >= 18) {
      callouts.push({
        id: 'aire-frio',
        label: 'AIRE FRÍO',
        worldPos: { x: 1.85, y: 0.08, z: 0.1 },
        anchorOffset: { x: 800, y: 1260 },
        accent: 'cyan',
        tabColor: '#38bdf8',
      });
    }
    if (globalBeat >= 20) {
      responseBanner = 'UN EJE COMPRIME EL AIRE';
    }
  } else if (globalBeat < 32) {
    chapterNumber = 3;
    titleLines = ['¿POR QUÉ NO SE FUNDE?'];
    titleHighlightWord = 'FUNDE?';
    chips = ['ESCAPE', 'COMPRESOR', 'EJE', 'BOOST'];
    activeChipIndex = 2;
    boostBar = Number(lerp(0.5, 1.5, (globalBeat - 24) / 7).toFixed(1));
    boostBarPlacement = 'top-left';
    if (globalBeat >= 24) {
      callouts.push({
        id: 'aceite',
        label: 'ACEITE A PRESIÓN',
        worldPos: { x: 0.0, y: 0.55, z: 0.1 },
        anchorOffset: { x: 740, y: 640 },
        accent: 'yellow',
        tabColor: '#facc15',
      });
    }
    if (globalBeat >= 25) {
      callouts.push({
        id: 'cojinete',
        label: 'COJINETE',
        worldPos: { x: 0.34, y: 0.1, z: 0.18 },
        anchorOffset: { x: 760, y: 1280 },
        accent: 'orange',
        tabColor: '#f97316',
      });
    }
    if (globalBeat >= 28) {
      responseBanner = 'FLOTA EN ACEITE';
    }
  } else if (globalBeat < 36) {
    chapterNumber = 4;
    titleLines = ['¿Y EL INTERCOOLER?'];
    titleHighlightWord = 'INTERCOOLER?';
    chips = ['ESCAPE', 'COMPRESOR', 'EJE', 'BOOST'];
    activeChipIndex = 3;
    // Placed cleanly top-left under chips so it NEVER overlaps Intercooler or its label
    boostBar = 1.5;
    boostBarPlacement = 'top-left';
    callouts.push({
      id: 'intercooler',
      label: 'INTERCOOLER',
      worldPos: { x: 0.85, y: -0.95, z: 0.3 },
      anchorOffset: { x: 280, y: 1080 },
      accent: 'cyan',
      tabColor: '#38bdf8',
    });
    if (globalBeat >= 33) {
      callouts.push({
        id: 'aire-denso',
        label: 'AIRE DENSO',
        worldPos: { x: -0.25, y: -1.12, z: 0.2 },
        anchorOffset: { x: 790, y: 1320 },
        accent: 'cyan',
        tabColor: '#38bdf8',
      });
    }
    if (globalBeat >= 34) {
      responseBanner = 'FRÍO = MÁS OXÍGENO';
    }
  } else if (globalBeat < 40) {
    titleLines = ['TODO JUNTO'];
    titleHighlightWord = 'JUNTO';
    boostBar = 1.6;
    boostBarPlacement = 'top-left';
    callouts.push(
      {
        id: 'all-turbina',
        label: 'TURBINA 900 °C',
        worldPos: { x: -0.96, y: 0.18, z: 0.16 },
        anchorOffset: { x: 240, y: 660 },
        accent: 'orange',
        tabColor: '#f97316',
      },
      {
        id: 'all-eje',
        label: 'EJE Y ACEITE',
        worldPos: { x: 0.0, y: 0.22, z: 0.12 },
        anchorOffset: { x: 540, y: 560 },
        accent: 'yellow',
        tabColor: '#facc15',
      },
      {
        id: 'all-comp',
        label: 'COMPRESOR',
        worldPos: { x: 0.9, y: 0.18, z: 0.16 },
        anchorOffset: { x: 840, y: 660 },
        accent: 'cyan',
        tabColor: '#38bdf8',
      },
      {
        id: 'all-ic',
        label: 'INTERCOOLER',
        worldPos: { x: 0.4, y: -0.95, z: 0.16 },
        anchorOffset: { x: 780, y: 1420 },
        accent: 'cyan',
        tabColor: '#38bdf8',
      },
    );
  } else if (globalBeat < 44) {
    titleLines = ['¿SUELTAS EL GAS?'];
    titleHighlightWord = 'GAS?';
    boostBar = globalBeat < 41 ? 1.6 : Number(lerp(1.6, 0.2, (globalBeat - 41) / 2.5).toFixed(1));
    boostBarPlacement = 'top-left';
    if (globalBeat >= 41) {
      const pop = Math.min(1, (globalBeat - 41) * 3);
      comicSticker = {
        text: '¡PSSH!',
        x: 740,
        y: 740,
        scale: lerp(0.55, 1.18, pop),
        color: '#38bdf8',
        borderColor: '#060914',
        italic: true,
      };
      responseBanner = 'LIBERA LA PRESIÓN';
    }
  } else if (globalBeat < 52) {
    // Dynamic Ramp 12.1 -> 12.3 -> 13.1 -> 13.2 -> 13.3 Real Speed
    if (globalBeat < 46) {
      titleLines = ['¡x2 PRESIÓN!'];
      titleHighlightWord = 'PRESIÓN!';
    } else if (globalBeat < 48) {
      titleLines = ['¡TURBO AL LÍMITE!'];
      titleHighlightWord = 'LÍMITE!';
    } else if (globalBeat < 49) {
      titleLines = ['¡MÁXIMO BOOST!'];
      titleHighlightWord = 'BOOST!';
    } else if (globalBeat < 50) {
      titleLines = ['¡A FONDO!'];
      titleHighlightWord = 'FONDO!';
    } else {
      // 13.3-13.4: Only the tilted red VELOCIDAD REAL stamp, NO extra RPM box!
      titleLines = [];
      realSpeedStamp = true;
    }
  } else if (globalBeat < 56) {
    if (globalBeat < 54) {
      titleLines = ['2.560 VUELTAS', 'POR SEGUNDO'];
      titleHighlightWord = '2.560';
    } else {
      titleLines = ['AIRE Y FUEGO.', 'PURO EMPUJE.'];
      titleHighlightWord = 'EMPUJE.';
    }
  } else {
    // Bars 15-16: Complete typewriter inside Bar 15, Bar 16 is 100% identical to Frame 0!
    titleLines = ['¿CÓMO FUNCIONA', 'UN TURBO?'];
    titleHighlightWord = 'TURBO?';
    subtitleText = '153.600 RPM: 10× MÁS QUE UN F1';
    if (globalBeat < 59.0) {
      const t = (globalBeat - 56) / 3.0;
      titleVisibleChars = Math.min(26, Math.floor(t * 26) + 2);
    } else {
      titleVisibleChars = 999;
    }
    callouts.push({
      id: 'car-hood-end',
      label: 'EL TURBO: AIRE A PRESIÓN',
      worldPos: { x: 0.88, y: 0.92, z: 0.35 },
      anchorOffset: { x: 540, y: 610 },
      accent: 'yellow',
    });
  }

  const blowOffOpen =
    globalBeat >= 41 && globalBeat < 44
      ? Math.min(1, (globalBeat - 41) * 4) * (1 - Math.max(0, (globalBeat - 43.2) / 0.8))
      : 0;

  return {
    frameIndex: clampedFrame,
    totalFrames: TOTAL_FRAMES,
    timeSec,
    bpm,
    bar,
    beatInBar,
    globalBeat,
    speedFactor,
    speedDenom,
    isRealSpeed,
    rpm,
    boostBar,
    boostBarPlacement,
    kmh,
    progressSteps,
    ledCount,
    skyDarkness,
    motionBlurAmount,
    whiteFlash,
    x2Event,
    titleLines,
    titleHighlightWord,
    titleVisibleChars,
    subtitleText,
    chapterNumber,
    chips,
    activeChipIndex,
    responseBanner,
    comicSticker,
    realSpeedStamp,
    callouts,
    cameraPos,
    cameraLookAt,
    cameraFov,
    carVisible,
    carOpacity,
    carHoodTransparent,
    carPositionZ,
    roadOffset: table.roadOffsets[clampedFrame],
    turboVisible,
    turboOpacity,
    turboScale,
    turboOffset,
    xrayAmount,
    cutawayAmount,
    blowOffOpen,
    machinePhase: table.phases[clampedFrame],
    particleHeat: speedDenom <= 8 ? 1.0 : 0.85,
    showIntercoolerParticles: globalBeat >= 28 && globalBeat < 54 && turboVisible,
    showOilParticles: globalBeat >= 22 && globalBeat < 52 && turboVisible,
    showExhaustParticles: globalBeat >= 6 && globalBeat < 54 && turboVisible,
    showColdAirParticles: globalBeat >= 14 && globalBeat < 54 && turboVisible,
    showBlowOffParticles: globalBeat >= 41 && globalBeat < 44 && turboVisible,
  };
}

export function getTaladroFrameState(frameIndex: number, bpm = DEFAULT_BPM): FrameState {
  const clampedFrame = ((frameIndex % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
  const globalBeat = clampedFrame / FRAMES_PER_BEAT;
  const bar = Math.floor(globalBeat / BEATS_PER_BAR) + 1;
  const beatInBar = Math.floor(globalBeat % BEATS_PER_BAR) + 1;
  const timeSec = (clampedFrame / FPS) * (DEFAULT_BPM / bpm);
  const table = getMachineTimeTable('taladro');

  const speedDenom = getTurboSpeedDenomAtBeat(globalBeat);
  const speedFactor = 1 / speedDenom;
  const isRealSpeed = speedDenom === 1;
  const rpm = Math.round(15360 / speedDenom);
  const ledCount = Math.max(1, Math.min(16, Math.round(16 - Math.log2(speedDenom) * 1.45)));
  const progressSteps = getProgressSteps(globalBeat);
  const motionBlurAmount = speedDenom >= 64 ? 0 : Math.min(1, (1 / speedDenom) * 1.15);
  const x2Event = evaluateX2Event(clampedFrame);
  const whiteFlash = clampedFrame === 1500 || clampedFrame === 1501;

  let titleLines: string[] = [];
  let titleHighlightWord: string | undefined;
  let subtitleText = '';
  let chapterNumber: number | null = null;
  let chips: string[] = [];
  let activeChipIndex = -1;
  let responseBanner: string | null = null;
  const callouts: FrameState['callouts'] = [];

  let cameraPos: Vec3Tuple = { x: 1.6, y: 0.45, z: 5.8 };
  let cameraLookAt: Vec3Tuple = { x: 0.0, y: 0.1, z: 0.0 };
  let xrayAmount = 0.22;
  let cutawayAmount = 0;

  if (globalBeat < 4 || globalBeat >= 56) {
    titleLines = ['¿CÓMO FUNCIONA', 'UN TALADRO?'];
    titleHighlightWord = 'TALADRO?';
    subtitleText = '15.360 RPM: MÁS RÁPIDO QUE UN F1';
    xrayAmount = 0.0;
    cameraPos = { x: 1.7, y: 0.4, z: 5.8 };
  } else if (globalBeat < 8) {
    titleLines = globalBeat < 6 ? ['DEMASIADO RÁPIDO'] : ['VAMOS A FRENARLO'];
    titleHighlightWord = globalBeat < 6 ? 'RÁPIDO' : 'FRENARLO';
    const t = (globalBeat - 4) / 4;
    xrayAmount = smoothstep(t);
    cameraPos = lerpVec3({ x: 1.7, y: 0.4, z: 5.8 }, { x: 0.0, y: 0.65, z: 3.9 }, t);
    cameraLookAt = { x: 0, y: 0.55, z: 0 };
  } else if (globalBeat < 16) {
    chapterNumber = 1;
    titleLines = ['¿QUÉ LO GIRA?'];
    titleHighlightWord = 'GIRA?';
    chips = ['IMÁN', 'BOBINA', 'ENGRANAJE', 'MANDRIL'];
    activeChipIndex = 0;
    xrayAmount = 0.9;
    cutawayAmount = 1.0;
    cameraPos = { x: 0.0, y: 0.65, z: 3.7 };
    cameraLookAt = { x: 0, y: 0.58, z: 0 };
    if (globalBeat >= 8) {
      callouts.push({ id: 'coil', label: 'BOBINA', worldPos: { x: -0.25, y: 0.94, z: 0.1 }, anchorOffset: { x: 260, y: 680 }, accent: 'orange', tabColor: '#f97316' });
    }
    if (globalBeat >= 10) {
      callouts.push({ id: 'rotor', label: 'ROTOR IMÁN', worldPos: { x: -0.25, y: 0.58, z: 0.18 }, anchorOffset: { x: 800, y: 1240 }, accent: 'red', tabColor: '#ef4444' });
    }
    if (globalBeat >= 12) responseBanner = 'EL MAGNETISMO EMPUJA EL ROTOR';
  } else if (globalBeat < 28) {
    chapterNumber = 2;
    titleLines = ['CAJA PLANETARIA'];
    titleHighlightWord = 'PLANETARIA';
    chips = ['IMÁN', 'BOBINA', 'ENGRANAJE', 'MANDRIL'];
    activeChipIndex = 2;
    xrayAmount = 0.85;
    cutawayAmount = 1.0;
    cameraPos = { x: 0.85, y: 0.65, z: 3.8 };
    cameraLookAt = { x: 0.55, y: 0.55, z: 0 };
    callouts.push({ id: 'satelites', label: 'ENGRANAJES', worldPos: { x: 0.6, y: 0.55, z: 0.2 }, anchorOffset: { x: 760, y: 680 }, accent: 'yellow', tabColor: '#facc15' });
    if (globalBeat >= 20) responseBanner = 'MULTIPLICA EL TORQUE 10×';
  } else if (globalBeat < 44) {
    chapterNumber = 3;
    titleLines = ['MANDRIL Y PUNTA'];
    titleHighlightWord = 'PUNTA';
    chips = ['IMÁN', 'BOBINA', 'ENGRANAJE', 'MANDRIL'];
    activeChipIndex = 3;
    xrayAmount = 0.55;
    cameraPos = { x: 1.45, y: 0.5, z: 4.2 };
    cameraLookAt = { x: 1.0, y: 0.55, z: 0 };
    callouts.push({ id: 'mandril', label: 'MANDRIL', worldPos: { x: 1.25, y: 0.55, z: 0.1 }, anchorOffset: { x: 780, y: 680 }, accent: 'cyan', tabColor: '#38bdf8' });
    if (globalBeat >= 36) responseBanner = 'FUERZA DIRECTA AL TORNILLO';
  } else if (globalBeat < 52) {
    titleLines = globalBeat >= 50 ? [] : ['¡A FONDO!'];
    titleHighlightWord = 'FONDO!';
    xrayAmount = 0.2;
    cameraPos = { x: 1.55, y: 0.45, z: 5.1 };
  } else {
    titleLines = ['256 VUELTAS', 'POR SEGUNDO'];
    titleHighlightWord = '256';
    xrayAmount = 0.0;
    cameraPos = lerpVec3({ x: 1.55, y: 0.45, z: 5.1 }, { x: 1.7, y: 0.4, z: 5.8 }, (globalBeat - 52) / 4);
  }

  return {
    frameIndex: clampedFrame,
    totalFrames: TOTAL_FRAMES,
    timeSec,
    bpm,
    bar,
    beatInBar,
    globalBeat,
    speedFactor,
    speedDenom,
    isRealSpeed,
    rpm,
    boostBar: null,
    boostBarPlacement: 'bottom-left',
    kmh: null,
    progressSteps,
    ledCount,
    skyDarkness: 1,
    motionBlurAmount,
    whiteFlash,
    x2Event,
    titleLines,
    titleHighlightWord,
    titleVisibleChars: 999,
    subtitleText,
    chapterNumber,
    chips,
    activeChipIndex,
    responseBanner,
    comicSticker: null,
    realSpeedStamp: globalBeat >= 50 && globalBeat < 52,
    callouts,
    cameraPos,
    cameraLookAt,
    cameraFov: 38,
    carVisible: false,
    carOpacity: 0,
    carHoodTransparent: 0,
    carPositionZ: 0,
    roadOffset: table.roadOffsets[clampedFrame],
    turboVisible: false,
    turboOpacity: 0,
    turboScale: 1,
    turboOffset: { x: 0, y: 0, z: 0 },
    xrayAmount,
    cutawayAmount,
    blowOffOpen: 0,
    machinePhase: table.phases[clampedFrame],
    particleHeat: 0.5,
    showIntercoolerParticles: false,
    showOilParticles: false,
    showExhaustParticles: false,
    showColdAirParticles: false,
    showBlowOffParticles: false,
    machineSubState: {
      drillTrigger: globalBeat >= 4 && globalBeat < 52 ? 1 : 0.5,
      screwProgress: (globalBeat % 16) / 16,
      coilPower: isRealSpeed ? 1 : 0.6,
    },
  };
}

export function getMachineFrameState(
  machineId: MachineId,
  frameIndex: number,
  bpm = DEFAULT_BPM,
): FrameState {
  if (machineId === 'taladro') {
    return getTaladroFrameState(frameIndex, bpm);
  }
  return getTurboFrameState(frameIndex, bpm);
}
