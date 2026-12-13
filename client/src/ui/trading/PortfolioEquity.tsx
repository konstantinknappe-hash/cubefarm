import { useTabletLocale } from '../tabletLocale';
import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Portfolio } from '../../../../shared/tabletPortfolio';

type Observation = Portfolio['equity'][number];
const dayMillis = 86_400_000;
const hourMillis = 3_600_000;

/** Keep separate cadence evidence around each interval, including isolated observations. */
export function equitySegments<T extends Observation>(observations: T[]): T[][] {
  const times = observations.map(({ at }) => Date.parse(at));
  const steps = times.slice(1).map((time, i) => time - times[i]);
  const adjacentDays = (edge: number) => Math.floor(times[edge + 1] / dayMillis) - Math.floor(times[edge] / dayMillis) <= 1;
  const dailyStep = (edge: number) => steps[edge] >= 12 * hourMillis && steps[edge] <= 30 * hourMillis && adjacentDays(edge);
  const segments: T[][] = [];
  for (const [index, point] of observations.entries()) {
    const segment = segments.at(-1);
    if (!segment) {
      segments.push([point]);
      continue;
    }
    const edge = index - 1;
    const nearby = [
      steps[edge - 1], steps[edge + 1],
      steps[edge - 1] < 12 * hourMillis ? steps[edge - 2] : 0,
      steps[edge + 1] < 12 * hourMillis ? steps[edge + 2] : 0,
    ]
      .filter((step) => step > 0 && step <= hourMillis).sort((a, b) => a - b);
    const median = nearby[Math.floor((nearby.length - 1) / 2)];
    const dailyRun = dailyStep(edge) && (dailyStep(edge - 1) || dailyStep(edge + 1));
    const contiguous = dailyRun || (nearby.length > 0
      ? steps[edge] <= Math.max(60_000, median * 3)
      : steps[edge] <= 30 * hourMillis && adjacentDays(edge));
    if (contiguous) segment.push(point);
    else segments.push([point]);
  }
  return segments;
}

/** Keep markers where time leaves room for them, including daily-to-intraday boundaries. */
export function equityMarkers<T extends Observation>(segments: T[][]): T[] {
  const first = segments[0]?.[0];
  const last = segments.at(-1)?.at(-1);
  if (!first || !last) return [];
  const dailySpacing = 12 * hourMillis;
  const spacing = Math.min(dailySpacing, (Date.parse(last.at) - Date.parse(first.at)) / 36);
  return segments.flatMap((segment) => segment.filter((point, index) => {
    if (index === 0 || index === segment.length - 1) return true;
    const time = Date.parse(point.at);
    const before = time - Date.parse(segment[index - 1].at);
    const after = Date.parse(segment[index + 1].at) - time;
    return Math.min(before, after) >= spacing || Math.max(before, after) >= dailySpacing;
  }));
}

export function equityScale(points: Observation[], rollingEnd?: number) {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || Date.parse(first.at) >= Date.parse(last.at)) return null;
  const end = rollingEnd ?? Date.parse(last.at);
  const start = rollingEnd === undefined ? Date.parse(first.at) : rollingEnd - dayMillis;
  const min = Math.min(...points.map(({ equity }) => equity));
  const max = Math.max(...points.map(({ equity }) => equity));
  const span = max - min || Math.max(1, Math.abs(min) * 0.02);
  const magnitude = 10 ** Math.floor(Math.log10(span / 4));
  const step = ([1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= span / 4) ?? 10) * magnitude;
  if (!Number.isFinite(step) || step <= 0) return null;
  let low = Math.floor(min / step);
  let high = Math.ceil(max / step);
  if (low === high) { low -= 2; high += 2; }
  return {
    start,
    end,
    ticks: Array.from({ length: high - low + 1 }, (_, index) => (high - index) * step),
    observations: points.map((point) => ({
      ...point,
      x: (Date.parse(point.at) - start) / (end - start),
      y: (high - point.equity / step) / (high - low),
    })),
    change: first.equity > 0 ? last.equity - first.equity : null,
    ratio: first.equity > 0 ? (last.equity - first.equity) / first.equity : null,
  };
}

export function valueTone(value: number | null) {
  return value === null || value === 0 ? 'neutral' : value > 0 ? 'positive' : 'negative';
}

export function PortfolioEquity({ portfolio, currency, stamp }: {
  portfolio: Portfolio; currency: (value: number) => string; stamp: (value: string | null) => string;
}) {
  const { t, locale } = useTabletLocale();
  const date = new Intl.DateTimeFormat(locale, { month: '2-digit', day: '2-digit' });
  const clock = new Intl.DateTimeFormat(locale, {
    hour: '2-digit', minute: '2-digit',
    ...(locale === 'de-DE' ? { hourCycle: 'h23' as const } : {}),
  });
  const changePercent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' });
  const changeMoney = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' });
  const rolling = portfolio.period.range === '1d';
  const rollingEnd = rolling && portfolio.observedAt ? Date.parse(portfolio.observedAt) : undefined;
  const scale = useMemo(() => equityScale(portfolio.equity, rollingEnd), [portfolio.equity, rollingEnd]);
  const { traces, restingMarkers } = useMemo(() => {
    const segments = equitySegments(scale?.observations ?? []);
    const traces = segments.filter((segment) => segment.length > 1).map((segment) => {
      const coordinates = segment.map(({ x, y }) => `${15 + 970 * x},${8 + 184 * y}`).join(' ');
      return { key: segment[0].at, coordinates, area: `${coordinates} ${15 + 970 * segment.at(-1)!.x},192 ${15 + 970 * segment[0].x},192` };
    });
    return { traces, restingMarkers: equityMarkers(segments) };
  }, [scale]);
  const gradient = useId();
  const [picked, setPicked] = useState<number | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  if (!scale) {
    const observation = portfolio.equity.at(-1);
    return <p className="muted">{rolling && <>
      {t("At least two equity observations at different times are needed in the rolling 24-hour window.")}
      {observation && <br />}
    </>}{observation
      ? t("Recorded equity: {{0}} · {{1}}", currency(observation.equity), stamp(observation.at))
      : !rolling && t("No equity observations in this range.")}{' · '}{t('{{0}} recorded observations', portfolio.equity.length)}</p>;
  }
  const { observations, ticks, change, ratio, start, end } = scale;
  const lastIndex = observations.length - 1;
  const active = picked === null ? null : observations[Math.min(picked, lastIndex)];
  const markers = active && !restingMarkers.includes(active) ? [...restingMarkers, active] : restingMarkers;
  const showTimes = rolling || end - start < dayMillis;
  const tickCurrency = new Intl.NumberFormat(locale, {
    style: 'currency', currency: 'USD', minimumFractionDigits: 0,
    maximumFractionDigits: Math.min(12, Math.max(0, 1 - Math.floor(Math.log10(Math.abs(ticks[0] - ticks[1]))))),
  });
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = picked ?? lastIndex;
    const destinations: Record<string, number> = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: lastIndex };
    const next = destinations[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setKeyboard(true);
    setPicked(Math.max(0, Math.min(lastIndex, next)));
  };
  const pickAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width - 0.015) / 0.97;
    let low = 0;
    let high = lastIndex;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (observations[middle].x < x) low = middle + 1;
      else high = middle;
    }
    const closest = low > 0 && Math.abs(observations[low - 1].x - x) < Math.abs(observations[low].x - x) ? low - 1 : low;
    setKeyboard(false);
    setPicked(closest);
  };
  return (
    <figure className="portfolio-chart" data-tone={valueTone(change)}>
      <div className="portfolio-chart-performance">
        <span>{rolling ? t("Equity change in the rolling 24-hour window") : t("Equity change in range")}</span>
        <strong data-tone={valueTone(change)}>{change === null || ratio === null ? '—' : `${changeMoney.format(change)} (${changePercent.format(ratio)})`}</strong>
        <small>{rolling
          ? t("This change uses recorded equity and includes any transfers reflected in it. Daily P&L is cash-flow adjusted and uses the UTC reporting day.")
          : t("Includes any transfers reflected in equity.")}</small>
      </div>
      <div className="portfolio-axis" aria-hidden="true">{ticks.map((tick) => <span key={tick}>{tickCurrency.format(tick)}</span>)}</div>
      <div className="portfolio-plot" tabIndex={0} role="group"
        aria-label={t("Equity chart, {{0}} recorded observations. Use arrow keys, Home or End to inspect observations.", observations.length)}
        onFocus={() => { setKeyboard(true); setPicked(lastIndex); }}
        onBlur={() => { setKeyboard(false); setPicked(null); }}
        onKeyDown={onKey}
        onPointerMove={pickAt}
        onPointerDown={(event) => { if (event.pointerType === 'touch') pickAt(event); }}
        onPointerLeave={() => { if (!keyboard) setPicked(null); }}
      >
        <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity=".25" />
            <stop offset="100%" stopColor="currentColor" stopOpacity=".02" />
          </linearGradient></defs>
          {ticks.map((tick, index) => {
            const y = 8 + 184 * index / (ticks.length - 1);
            return <line className="portfolio-gridline" key={tick} x1={0} x2={1000} y1={y} y2={y} vectorEffect="non-scaling-stroke" />;
          })}
          {traces.map(({ key, coordinates, area }) => <g key={key}>
            <polygon points={area} fill={`url(#${gradient})`} />
            <polyline className="portfolio-trace" vectorEffect="non-scaling-stroke" points={coordinates} />
          </g>)}
          {markers.map((point, index) => <line key={index} className="portfolio-observation" data-active={point === active}
            x1={15 + 970 * point.x} x2={15 + 970 * point.x}
            y1={8 + 184 * point.y} y2={8 + 184 * point.y}
            strokeWidth={point === active ? 9 : 6} vectorEffect="non-scaling-stroke" />)}
        </svg>
        {active && <div className="portfolio-tooltip" data-left={active.x > 0.5} role={keyboard ? 'status' : undefined}>
          <strong>{currency(active.equity)}</strong><span>{stamp(active.at)}</span>
        </div>}
      </div>
      <div className="portfolio-dates" aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => <span key={fraction}>
          {(showTimes ? clock : date).format(start + fraction * (end - start))}
        </span>)}
      </div>
      <figcaption>
        {stamp(observations[0].at)} – {stamp(observations[lastIndex].at)} · {t("{{0}} recorded observations", observations.length)}
        <br />{t("The line and shading guide the eye between recorded points. Gaps remain unconnected.")}
      </figcaption>
    </figure>
  );
}
