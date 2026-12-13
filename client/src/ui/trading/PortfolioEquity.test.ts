import { expect, it } from 'vitest';
import { equityMarkers, equityScale, equitySegments, valueTone } from './PortfolioEquity';

const point = (day: string, equity: number) => ({ at: `2025-01-${day}T00:00:00Z`, equity });

it('draws lines only between observations on the same or adjacent UTC days', () => {
  const first = point('01', 100);
  const same = { at: '2025-01-01T22:00:00Z', equity: 106 };
  const next = point('02', 108);
  const isolated = point('05', 90);
  const later = point('10', 100);
  const last = point('11', 105);
  expect(equitySegments([first, same, next, isolated, later, last])).toEqual([[first, same, next], [isolated], [later, last]]);
});

it('keeps daily history connected and sparse markers visible beside a dense intraday tail', () => {
  const daily = [point('01', 100), point('03', 101), point('04', 102), point('05', 103)];
  const dense = Array.from({ length: 60 }, (_, i) => ({
    at: new Date(Date.parse(daily[3].at) + (i + 1) * 600_000).toISOString(),
    equity: 104 + i,
  }));
  const observations = [...daily, ...dense];
  const segments = equitySegments(observations);
  expect(segments).toEqual([[daily[0]], [...daily.slice(1), ...dense]]);
  expect(equityMarkers(segments)).toEqual([...daily, dense.at(-1)]);
});

it('retains spaced marks and suppresses a tight cluster in the same short range', () => {
  const observations = ['00:00', '00:20', '00:40', '00:41', '00:42', '01:00']
    .map((time, equity) => ({ at: `2025-01-01T${time}:00Z`, equity }));
  expect(equityMarkers([observations])).toEqual([observations[0], observations[1], observations[5]]);
});

it('leaves a daily gap before the intraday tail open even when the adjacent run changes cadence', () => {
  const daily = [point('01', 100), point('02', 101)];
  const burst = ['00:00', '00:10', '00:20', '00:30'].map((time, equity) => ({
    at: `2025-01-04T${time}:00Z`, equity,
  }));
  expect(equitySegments([...daily, ...burst])).toEqual([daily, burst]);
});

it('keeps widely separated sparse observations distinct even across adjacent UTC dates', () => {
  const early = point('01', 100);
  const late = { at: '2025-01-02T23:00:00Z', equity: 120 };
  expect(equitySegments([early, late])).toEqual([[early], [late]]);
});

it('keeps dense intraday outages open without adding observations', () => {
  const marks = ['00:00', '00:10', '00:20', '02:00', '02:10', '02:20']
    .map((time, equity) => ({ at: `2025-01-01T${time}:00Z`, equity }));
  expect(equitySegments(marks)).toEqual([marks.slice(0, 3), marks.slice(3)]);
});

it('preserves actual observations and positions gaps by recorded time', () => {
  const points = [point('01', 100), point('02', 108), point('05', 90)];
  const plot = equityScale(points)!;
  expect(plot.observations.map(({ at, equity }) => ({ at, equity }))).toEqual(points);
  expect(plot.observations.map(({ x }) => x)).toEqual([0, 0.25, 1]);
  expect(plot.ticks.length).toBeGreaterThan(2);
  expect(plot.ticks[0]).toBeGreaterThanOrEqual(108);
  expect(plot.ticks.at(-1)).toBeLessThanOrEqual(90);
  expect(plot.change).toBe(-10);
  expect(plot.ratio).toBe(-0.1);
});

it('requires distinct timestamps and a positive baseline for selected-range performance', () => {
  expect(equityScale([])).toBeNull();
  expect(equityScale([point('01', 100), point('01', 101)])).toBeNull();
  expect(equityScale([point('01', 0), point('02', 100)])).toMatchObject({ change: null, ratio: null });
  expect(equityScale([point('01', 100), point('02', 100)])).toMatchObject({ change: 0, ratio: 0 });
});

it('styles zero and unavailable values neutrally', () => {
  expect([null, 0, 9, -9].map(valueTone)).toEqual(['neutral', 'neutral', 'positive', 'negative']);
});

it('positions recorded points within the full rolling day without adding a baseline', () => {
  const first = { at: '2025-01-02T18:00:00Z', equity: 120 };
  const last = point('03', 108);
  const end = Date.parse(last.at);
  const plot = equityScale([first, last], end)!;
  expect(plot.start).toBe(Date.parse(point('02', 0).at));
  expect(plot.observations.map(({ x }) => x)).toEqual([0.75, 1]);
  expect(plot.change).toBe(-12);
  expect(equityScale([last], end)).toBeNull();
});
