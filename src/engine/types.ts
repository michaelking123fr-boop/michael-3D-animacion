export type ThemeId = 'SYNTHWAVE' | 'WORKSHOP';

export type MachineId = 'turbo' | 'taladro';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CalloutTarget {
  id: string;
  label: string;
  worldPos: Vec3Tuple;
  anchorOffset?: { x: number; y: number };
  accent?: 'cyan' | 'yellow' | 'orange' | 'red' | 'cream';
  tabColor?: string;
}

export interface X2EventState {
  active: boolean;
  progress: number; // 0..1 over ~0.35s (21 frames)
  flashBadge: boolean; // frames 0..5
  ringRadius: number; // expanding 1px ring radius
  ringAlpha: number;
  stickerScale: number; // scale-pop x2 sticker
  labelText: string;
}

export interface ComicStickerState {
  text: string;
  x: number; // in 270x480 space
  y: number;
  scale: number;
  color: string;
  borderColor: string;
  italic: boolean;
}

export interface FrameState {
  frameIndex: number;
  totalFrames: number;
  timeSec: number;
  bpm: number;
  bar: number; // 1..16
  beatInBar: number; // 1..4
  globalBeat: number; // 0..63.999
  speedFactor: number; // e.g. 1, 0.5, ..., 1/1024
  speedDenom: number; // 1, 2, 4, ..., 1024
  isRealSpeed: boolean;
  rpm: number;
  boostBar: number | null;
  boostBarPlacement?: 'top-left' | 'bottom-left';
  kmh: number | null;
  progressSteps: number; // 0..6 for synthwave squares, 0..12 for workshop bolts
  ledCount: number; // 0..16
  skyDarkness: number; // 0 (sunset) .. 1 (deep indigo)
  motionBlurAmount: number; // 0 at 1/1024, up to 1 at 1x
  whiteFlash: boolean; // 2-frame impact flash
  x2Event: X2EventState;

  // Typography & HUD overlays
  titleLines: string[];
  titleHighlightWord?: string;
  titleVisibleChars: number; // for typewriter loop on bar 1 & 15-16
  subtitleText: string;
  chapterNumber: number | null;
  chapterBanner?: string;
  chips: string[];
  activeChipIndex: number;
  responseBanner: string | null;
  comicSticker: ComicStickerState | null;
  realSpeedStamp: boolean;
  callouts: CalloutTarget[];

  // 3D Camera & Machine kinematics
  cameraPos: Vec3Tuple;
  cameraLookAt: Vec3Tuple;
  cameraFov: number;
  carVisible: boolean;
  carOpacity: number; // 0..1 smooth fade in/out
  carHoodTransparent: number; // 0..1 hood turns transparent during Bar 2 dive
  carPositionZ: number;
  roadOffset: number;
  turboVisible: boolean;
  turboOpacity: number; // 0..1
  turboScale: number; // 0.28..0.86
  turboOffset: Vec3Tuple; // seats inside hood during transitions
  xrayAmount: number; // 0 = solid, 1 = full x-ray shell
  cutawayAmount: number; // 0 = closed, 1 = open cutaway
  blowOffOpen: number; // 0..1
  machinePhase: number; // deterministic integrated phase (radians) wrapped cleanly for loop
  particleHeat: number; // 0..1
  showIntercoolerParticles: boolean;
  showOilParticles: boolean;
  showExhaustParticles: boolean;
  showColdAirParticles: boolean;
  showBlowOffParticles: boolean;
  machineSubState?: {
    drillTrigger: number;
    screwProgress: number;
    coilPower: number;
  };
}

export interface MachineMeta {
  id: MachineId;
  name: string;
  subtitle: string;
  defaultTheme: ThemeId;
  maxRpm: number;
  totalBars: number;
  beatsPerBar: number;
  defaultBpm: number;
  fps: number;
  totalFrames: number;
}

export interface AudioConfig {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  customAudioBuffer: AudioBuffer | null;
  customAudioName: string | null;
  bpm: number;
  offsetMs: number;
}

export interface ExportStatus {
  active: boolean;
  mode: 'mp4' | 'qa' | null;
  progress: number; // 0..1
  message: string;
  error: string | null;
}
