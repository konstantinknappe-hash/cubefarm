import { expect, it } from 'vitest';
import { strategyScale } from './strategyScale';

it('gives equal space to equal gains and losses and centers zero', () => {
  const { ticks, position } = strategyScale([-63, 63, 0], true);
  expect(ticks).toEqual([-70, -35, 0, 35, 70]);
  expect(position(0)).toBe(50);
  expect(50 - position(-63)).toBeCloseTo(position(63) - 50);
});

it('uses a zero-based axis for unsigned values and handles all-zero groups', () => {
  expect(strategyScale([0, 8], false).position(0)).toBe(0);
  expect(strategyScale([0, 0], true).position(0)).toBe(50);
  expect(strategyScale([0, -8], false).position(-8)).toBe(0);
});
