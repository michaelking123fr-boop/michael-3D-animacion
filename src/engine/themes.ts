import { ThemeId } from './types';

export interface ThemePalette {
  id: ThemeId;
  outlineHex: string;
  outlineRgb: [number, number, number];
  paletteHex: string[];
  paletteRgbNormalized: number[]; // flat [r,g,b, ...] 0..1 for shader uniform (max 24 colors)
  hud: {
    bgDeep: string;
    bgPanel: string;
    borderPrimary: string;
    borderSecondary: string;
    textPrimary: string;
    textDark: string;
    accentYellow: string;
    accentOrange: string;
    accentCyan: string;
    accentRed: string;
    accentGreen: string;
    accentPink: string;
    chipInactiveBg: string;
    chipInactiveText: string;
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildNormalizedPalette(hexList: string[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < 24; i++) {
    const hex = hexList[Math.min(i, hexList.length - 1)];
    const [r, g, b] = hexToRgbTuple(hex);
    out.push(r / 255, g / 255, b / 255);
  }
  return out;
}

const SYNTHWAVE_PALETTE_HEX = [
  '#0a0617', // deep indigo black
  '#0d0a1f', // outline dark indigo
  '#13102e', // night indigo
  '#1e1840', // mid indigo
  '#261b46', // twilight violet
  '#312353', // dusk purple
  '#5a5186', // lavender shadow
  '#5271a2', // steel blue
  '#90a6d1', // bright steel / silver
  '#ffd7a8', // peach block light
  '#f2c69c', // peach mid
  '#c8734b', // copper / hot exhaust
  '#e1d3bd', // cream
  '#5fc8ff', // HUD cyan / cold air
  '#ffd23f', // title yellow
  '#ff8c42', // sunset orange
  '#ff6fa0', // synth pink
  '#4cd964', // LED green
  '#e63946', // sports car red
  '#8b1e24', // dark car red shadow
  '#ffffff', // pure highlight
];

const WORKSHOP_PALETTE_HEX = [
  '#09112d', // deep navy
  '#0c0b22', // outline dark navy
  '#110f29', // workshop dark
  '#1b1a33', // dark slate
  '#2b2a3f', // mid slate
  '#4a4c6b', // steel dark
  '#697194', // steel mid
  '#90a6d1', // steel light
  '#fcc121', // hazard yellow
  '#fcdb61', // bright yellow
  '#fef5dd', // cream
  '#c45244', // red accent
  '#fda66a', // peach warm
  '#5688b3', // workshop blue
  '#8ff0c9', // LCD green
  '#c8734b', // copper coil
  '#e1d3bd', // warm cream shadow
  '#ffffff', // pure highlight
];

export const THEMES: Record<ThemeId, ThemePalette> = {
  SYNTHWAVE: {
    id: 'SYNTHWAVE',
    outlineHex: '#0d0a1f',
    outlineRgb: hexToRgbTuple('#0d0a1f'),
    paletteHex: SYNTHWAVE_PALETTE_HEX,
    paletteRgbNormalized: buildNormalizedPalette(SYNTHWAVE_PALETTE_HEX),
    hud: {
      bgDeep: '#0a0617',
      bgPanel: '#13102e',
      borderPrimary: '#5fc8ff',
      borderSecondary: '#ffd23f',
      textPrimary: '#ffffff',
      textDark: '#0a0617',
      accentYellow: '#ffd23f',
      accentOrange: '#ff8c42',
      accentCyan: '#5fc8ff',
      accentRed: '#e63946',
      accentGreen: '#4cd964',
      accentPink: '#ff6fa0',
      chipInactiveBg: '#13102e',
      chipInactiveText: '#5a5186',
    },
  },
  WORKSHOP: {
    id: 'WORKSHOP',
    outlineHex: '#0c0b22',
    outlineRgb: hexToRgbTuple('#0c0b22'),
    paletteHex: WORKSHOP_PALETTE_HEX,
    paletteRgbNormalized: buildNormalizedPalette(WORKSHOP_PALETTE_HEX),
    hud: {
      bgDeep: '#09112d',
      bgPanel: '#1b1a33',
      borderPrimary: '#0c0b22',
      borderSecondary: '#fcc121',
      textPrimary: '#fef5dd',
      textDark: '#0c0b22',
      accentYellow: '#fcc121',
      accentOrange: '#fda66a',
      accentCyan: '#5688b3',
      accentRed: '#c45244',
      accentGreen: '#8ff0c9',
      accentPink: '#fda66a',
      chipInactiveBg: '#1b1a33',
      chipInactiveText: '#697194',
    },
  },
};
