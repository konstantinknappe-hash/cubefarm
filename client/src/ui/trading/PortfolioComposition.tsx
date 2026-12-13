import { useState } from 'react';
import type { Portfolio } from '../../../../shared/tabletPortfolio';
import { useTabletLocale } from '../tabletLocale';

const colors = ['#22e39a', '#a77bff', '#ffc04d', '#ff859a', '#8cc6ff', '#d2ea87'];
const unavailable = {
  incomplete: 'Comparable cash, positions and equity are required for an allocation chart.',
  'non-positive-equity': 'Allocation and exposure percentages require positive equity.',
  'short-or-leveraged': 'Allocation is unavailable for short or leveraged portfolios. See signed net exposure above.',
  'other-components': 'Allocation is unavailable when other recorded assets or liabilities affect equity.',
};

function positionColors(symbols: string[]) {
  const assigned = new Map<string, string>();
  const used = new Set<number>();
  for (const symbol of symbols.sort()) {
    const hash = Array.from(symbol).reduce((value, character) => (Math.imul(value, 31) + character.charCodeAt(0)) >>> 0, 0);
    let slot = hash % colors.length;
    if (used.size < colors.length) {
      while (used.has(slot)) slot = (slot + 1) % colors.length;
      used.add(slot);
      assigned.set(symbol, colors[slot]);
    } else {
      assigned.set(symbol, `hsl(${hash % 360} 72% 68%)`);
    }
  }
  return assigned;
}

export function PortfolioComposition({ data, money, percent }: {
  data: Portfolio['composition']; money: (value: number | null) => string; percent: (value: number | null) => string;
}) {
  const { t } = useTabletLocale();
  const [picked, setPicked] = useState<number | null>(null);
  if (!data) return <p className="muted">{t(unavailable.incomplete)}</p>;
  if (data.status !== 'ready') return <p className="muted">{t(unavailable[data.status])}</p>;
  const pickedItem = picked === null ? undefined : data.items[picked];
  const accents = positionColors(data.items.flatMap(({ symbol }) => symbol === null ? [] : [symbol]));
  const sliceColor = (symbol: string | null) => symbol === null ? 'var(--trading-allocation-cash)' : accents.get(symbol);
  const label = (symbol: string | null) => symbol ?? t('Cash');
  let offset = 0;
  return <>
    <div className="portfolio-donut">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="48" className="portfolio-donut-track" />
        {data.items.map((item, index) => {
          const start = offset;
          offset += item.ratio;
          return item.ratio > 0 && <circle key={item.symbol ?? 'cash'} cx="60" cy="60" r="48" pathLength="100"
            className="portfolio-donut-slice" stroke={sliceColor(item.symbol)} transform="rotate(-90 60 60)"
            strokeDasharray={`${item.ratio * 100} 100`} strokeDashoffset={-start * 100}
            opacity={picked === null || picked === index ? 1 : 0.3}
            onPointerEnter={() => setPicked(index)} onPointerLeave={() => setPicked(null)} />;
        })}
      </svg>
      <div className="portfolio-donut-center">
        <strong>{percent(data.investedRatio)}</strong><small>{t('Invested capital')}</small>
      </div>
    </div>
    <div className="portfolio-allocation-detail" role="status">
      {pickedItem && <span>{label(pickedItem.symbol)} · {percent(pickedItem.ratio)} · {money(pickedItem.value)}</span>}
    </div>
    <ul className="portfolio-allocation-legend">
      {data.items.map((item, index) => <li key={item.symbol ?? 'cash'}>
        <button type="button" aria-pressed={picked === index} onClick={() => setPicked(index)}
          onFocus={() => setPicked(index)} onBlur={() => setPicked(null)}
          onPointerEnter={() => setPicked(index)} onPointerLeave={(event) => {
            if (document.activeElement !== event.currentTarget) setPicked(null);
          }}>
          <i style={{ backgroundColor: sliceColor(item.symbol) }} aria-hidden="true" />
          <span>{label(item.symbol)}</span><strong>{percent(item.ratio)}</strong><span>{money(item.value)}</span>
        </button>
      </li>)}
    </ul>
  </>;
}
