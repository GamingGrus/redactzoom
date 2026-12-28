import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSafety,
  codecString,
  escapeLiteral,
  interpolateKeyframes,
  isAllowedDetection,
  isMaskActive,
  lineSignature,
  maskAppearance,
  migrateProject,
  paddedGeometry,
  trimSelection,
  validateCustomRegex
} from '../redaction-core.mjs';

test('interpolates keyframes linearly and holds the nearest endpoint', () => {
  const item = {
    x: 2, y: 3, w: 10, h: 8,
    keyframes: [
      { t: 1, x: 10, y: 20, w: 30, h: 40 },
      { t: 3, x: 30, y: 40, w: 50, h: 60 }
    ]
  };
  assert.deepEqual(interpolateKeyframes(item, 2), { x: 20, y: 30, w: 40, h: 50 });
  assert.deepEqual(interpolateKeyframes(item, 0), { x: 10, y: 20, w: 30, h: 40 });
  assert.deepEqual(interpolateKeyframes(item, 4), { x: 30, y: 40, w: 50, h: 60 });
  assert.deepEqual(interpolateKeyframes({ x: 2, y: 3, w: 10, h: 8 }, 4), { x: 2, y: 3, w: 10, h: 8 });
});

test('padding clamps each edge to frame bounds and timing uses lead/trail frames', () => {
  assert.deepEqual(paddedGeometry({ x: 3, y: 5, w: 20, h: 10 }, 8), { x: 0, y: 0, w: 31, h: 23 });
  assert.deepEqual(paddedGeometry({ x: 1268, y: 710, w: 30, h: 20 }, 24), { x: 1244, y: 686, w: 36, h: 34 });
  assert.equal(isMaskActive({ a: 2, b: 3 }, 1.95, 2, 0, 30), true);
  assert.equal(isMaskActive({ a: 2, b: 3 }, 3.05, 0, 2, 30), true);
  assert.equal(isMaskActive({ a: 2, b: 3 }, 3.1, 0, 3, 30), false);
});

test('regex validation and exact, geometry-scoped OCR exclusions behave safely', () => {
  assert.equal(validateCustomRegex('TOKEN=[A-Za-z0-9]{8,}').test('TOKEN=abc12345'), true);
  assert.throws(() => validateCustomRegex('(a+)+$'), /Unsafe/);
  assert.throws(() => validateCustomRegex('(?=secret)'), /Unsafe/);
  assert.equal(escapeLiteral('a.b+[x]'), 'a\\.b\\+\\[x\\]');
  const words = [{ start: 0, end: 9, x: 10, y: 20, w: 30, h: 8 }];
  const signature = lineSignature({ full: 'token-123', time: 2 }, words);
  const same = lineSignature({ full: 'token-123', time: 19 }, words);
  const different = lineSignature({ full: 'other text', time: 2 }, words);
  assert.equal(same, signature);
  assert.notEqual(different, signature);
  assert.doesNotMatch(signature, /token/i);
  assert.equal(isAllowedDetection(' TOKEN-123 ', signature, new Set(['token-123']), new Set()), true);
  assert.equal(isAllowedDetection('token-123', signature, new Set(['token']), new Set()), true);
  assert.equal(isAllowedDetection('token-123', signature, new Set(), new Set([signature])), true);
  assert.equal(isAllowedDetection('other text', different, new Set(), new Set([signature])), false);
  assert.equal(isAllowedDetection('token-123', signature, new Set(), new Set()), false);
});

test('v1 projects migrate without altering their old mask geometry', () => {
  const oldMask = { kind: 's', x: 1, y: 2, w: 30, h: 20, a: 0, b: 2 };
  const project = migrateProject({ version: 1, demo: true, items: [oldMask] });
  assert.equal(project.version, 2);
  assert.deepEqual(project.items[0], { ...oldMask, keyframes: [] });
  assert.deepEqual(project.safety, { padding: 0, leadFrames: 0, trailFrames: 0, forceSmartSolid: true });
  assert.throws(() => migrateProject({ version: 9, items: [] }), /Invalid/);
});

test('safety preferences are clamped and only smart masks get the smart solid default', () => {
  assert.deepEqual(cleanSafety({ padding: 25, leadFrames: -2, trailFrames: 9, forceSmartSolid: false }), {
    padding: 24, leadFrames: 0, trailFrames: 3, forceSmartSolid: false
  });
  assert.deepEqual(maskAppearance({ effect: 'blur', smart: true }, false, true), { effect: 'black', opacity: 100, maskRadius: 0 });
  assert.equal(maskAppearance({ effect: 'blur', smart: false }, false, true).effect, 'blur');
  assert.equal(maskAppearance({ effect: 'blur' }, true, false).effect, 'black');
});

test('trim ranges reject inverted and out-of-duration intervals', () => {
  assert.deepEqual(trimSelection(1, 4, 10), { in: 1, out: 4 });
  assert.equal(trimSelection(4, 4, 10), null);
  assert.equal(trimSelection(1, 11, 10), null);
});

test('AVC and VP9 codec strings select a level appropriate to requested settings', () => {
  assert.match(codecString('avc', 1920, 1080, 60, 16_000_000), /^avc1\.6400/);
  assert.match(codecString('vp9', 3840, 2160, 60, 16_000_000), /^vp09\.00\.51\.08$/);
  assert.equal(codecString('vp8', 1920, 1080, 30, 5_000_000), 'vp8');
});
