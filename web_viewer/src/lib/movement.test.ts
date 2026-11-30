import { describe, expect, it } from 'vitest';
import { freeFlyStep, walkStep } from './movement';

describe('exploration movement', () => {
  it('keeps diagonal movement at the same speed as straight movement', () => {
    const straight = walkStep(0, 1, 0, 3);
    const diagonal = walkStep(0, 1, 1, 3);
    expect(Math.hypot(...straight)).toBeCloseTo(3);
    expect(Math.hypot(...diagonal)).toBeCloseTo(3);
    expect(diagonal[1]).toBe(0);
  });

  it('moves W and S along a pitched camera direction in free-fly', () => {
    const lookingDown: [number, number, number] = [0, -0.6, -0.8];
    const lookingUp: [number, number, number] = [0, 0.6, -0.8];
    expect(freeFlyStep(lookingDown, [1, 0, 0], 1, 0, 0, 2)[1]).toBeCloseTo(-1.2);
    expect(freeFlyStep(lookingUp, [1, 0, 0], 1, 0, 0, 2)[1]).toBeCloseTo(1.2);
    expect(freeFlyStep(lookingDown, [1, 0, 0], -1, 0, 0, 2)[1]).toBeCloseTo(1.2);
  });

  it('normalizes combined camera-relative and vertical free-fly input', () => {
    const step = freeFlyStep([0, 0, -1], [1, 0, 0], 1, 1, 1, 3);
    expect(Math.hypot(...step)).toBeCloseTo(3);
    expect(step[0]).toBeGreaterThan(0);
    expect(step[1]).toBeGreaterThan(0);
    expect(step[2]).toBeLessThan(0);
  });

  it('supports world-vertical controls in free-fly', () => {
    expect(freeFlyStep([0, 0, -1], [1, 0, 0], 0, 0, 1, 2)).toEqual([0, 2, 0]);
    expect(freeFlyStep([0, 0, -1], [1, 0, 0], 0, 0, -1, 2)).toEqual([0, -2, 0]);
  });
});
