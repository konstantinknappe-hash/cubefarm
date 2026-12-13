// Sortable, paginated tables local to Diagnostics & History.
import { useState, type ReactNode } from 'react';
import { useDiagnosticsLocale } from './diagnosticsHistoryLocale';

type Column<Row> = { name: string; value: (row: Row) => string | number | null; render?: (row: Row) => ReactNode };
const pageSize = 10;

export function DiagnosticsTable<Row extends { id: string }>({
  rows, columns, selected, open, initialColumn, descending = false, filters, empty, unavailable, summary,
}: {
  rows: Row[]; columns: Column<Row>[]; selected?: string; open: (id: string) => void; initialColumn: number;
  descending?: boolean; filters: object; empty: string; unavailable?: boolean; summary?: string;
}) {
  const { t, count } = useDiagnosticsLocale();
  const [sort, setSort] = useState({ column: initialColumn, descending });
  const [paging, setPaging] = useState<{ page: number; filters: object; ids: string }>();
  const value = columns[sort.column].value;
  const ordered = rows.toSorted((a, b) => {
    const left = value(a), right = value(b);
    if (left === null || right === null) return Number(left === null) - Number(right === null) || a.id.localeCompare(b.id);
    const comparison = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right));
    return (sort.descending ? -comparison : comparison) || a.id.localeCompare(b.id);
  });
  const ids = JSON.stringify(rows.map((row) => row.id));
  const pages = Math.ceil(ordered.length / pageSize);
  const page = paging?.filters === filters && paging.ids === ids ? Math.min(paging.page, Math.max(0, pages - 1)) : 0;
  const from = page * pageSize;
  const to = Math.min(from + pageSize, ordered.length);

  return <>
    {!unavailable && summary !== '' && <p className="status-meta">{summary ?? `${t('Matching supplied records')}: ${count(ordered.length)}`}
      {ordered.length > 0 && (summary === undefined || pages > 1) && <> · {count(from + 1)}–{count(to)} / {count(ordered.length)}</>}</p>}
    {ordered.length ? <div className="status-table-scroll"><table className="status-table dh-table">
      <thead><tr>{columns.map(({ name }, i) => <th key={name} scope="col"
        aria-sort={sort.column === i ? sort.descending ? 'descending' : 'ascending' : 'none'}>
        <button type="button" onClick={() => {
          setSort({ column: i, descending: sort.column === i && !sort.descending });
          setPaging(undefined);
        }}>{t(name)} <span aria-hidden="true">{i === sort.column ? sort.descending ? '↓' : '↑' : '↕'}</span></button>
      </th>)}</tr></thead>
      <tbody>{ordered.slice(from, to).map((row) => <tr key={row.id} className={selected === row.id ? 'status-selected' : undefined}>
        {columns.map(({ name, value: field, render }, i) => <td key={name} data-label={t(name)}>{i === 0 ?
          <button type="button" className="status-link" aria-pressed={selected === row.id} onClick={() => open(row.id)}>
            {render?.(row) ?? field(row)}
          </button> : render?.(row) ?? field(row)}</td>)}
      </tr>)}</tbody>
    </table></div> : <p className="status-empty">{t(unavailable ? 'No diagnostic evidence supplied' : empty)}</p>}
    {pages > 1 && <nav className="status-pagination" aria-label={t('Page')}>
      <span className="status-meta">{t('Page')} {count(page + 1)} / {count(pages)}</span>
      <button className="btn btn-small" type="button" disabled={page === 0}
        onClick={() => setPaging({ filters, ids, page: page - 1 })}>{t('Previous page')}</button>
      <button className="btn btn-small" type="button" disabled={page + 1 === pages}
        onClick={() => setPaging({ filters, ids, page: page + 1 })}>{t('Next page')}</button>
    </nav>}
  </>;
}
