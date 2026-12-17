import { expect, test } from 'vitest';
import { encodeFrame, encodeControl, decodeMsg } from '../../src/link/protocol.js';

const frame = {
  balls: [{ id: 1, x: 100.26, y: 200.71 }],
  cueId: 1,
  segments: [{ kind: 'cue', pts: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }],
  potted: false,
  state: 'aim',
};

test('frame round trip', () => {
  const m = decodeMsg(encodeFrame(frame));
  expect(m.t).toBe('frame');
  expect(m.cueId).toBe(1);
  expect(m.balls[0].x).toBeCloseTo(100.3, 1);
  expect(m.segments[0].pts).toHaveLength(2);
  expect(m.state).toBe('aim');
});

test('control round trip', () => {
  expect(decodeMsg(encodeControl({ t: 'manualDir', dir: null }))).toEqual({ t: 'manualDir', dir: null });
  expect(decodeMsg(encodeControl({ t: 'pickCue', x: 5, y: 6 }))).toEqual({ t: 'pickCue', x: 5, y: 6 });
});

test('unknown type or bad json returns null', () => {
  expect(decodeMsg('{"t":"hack"}')).toBeNull();
  expect(decodeMsg('not json')).toBeNull();
});

test('frame stays under 1KB with 16 balls and 4 segments', () => {
  const big = {
    ...frame,
    balls: Array.from({ length: 16 }, (_, i) => ({ id: i, x: 1234.567, y: 987.654 })),
    segments: Array.from({ length: 4 }, () => ({ kind: 'object', pts: [{ x: 1234.5, y: 987.6 }, { x: 2000.1, y: 10.2 }, { x: 5.5, y: 6.6 }] })),
  };
  expect(encodeFrame(big).length).toBeLessThan(1024);
});
