import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHdFontString } from './hdFont';

test('hdFont builds valid Spanish geometric font strings for display, hud, and sticker roles', () => {
  const display = buildHdFontString({ size: 62, role: 'display', weight: 800 });
  assert.match(display, /^800 62px 'Montserrat'/);

  const hud = buildHdFontString({ size: 32, role: 'hud', weight: 700 });
  assert.match(hud, /^700 32px 'Rajdhani'/);

  const sticker = buildHdFontString({ size: 74, role: 'sticker', weight: 800, italic: true });
  assert.match(sticker, /^italic 800 74px 'Montserrat'/);
});
