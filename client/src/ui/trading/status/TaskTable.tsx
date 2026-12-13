// Sorting and filters over the supplied task selection.
import { useState } from 'react';
import { backends, taskKinds, taskStates, type StatusHistory } from '../../../../../shared/tabletSystemStatus';
import { inTaskWindow, suppliedTaskCounts, taskTimestamp, taskTone, type TaskRecord } from './agentsTasksData';
import { useAgentsLocale } from './agentsTasksLocale';
import { Select, shortId } from './statusComponents';

export type TaskFilters = { state: 'all' | TaskRecord['state']; kind: string; backend: string; search: string; completedWindow: boolean };
export const defaultTaskFilters: TaskFilters = { state: 'all', kind: 'all', backend: 'all', search: '', completedWindow: false };
const pageSize = 10;

export function TaskTable({ records, filters, daily, unavailable, verifiedEmpty, selected, change, open }: {
  records: TaskRecord[]; filters: TaskFilters; daily?: StatusHistory; unavailable: boolean; verifiedEmpty: boolean;
  selected?: string; change: (next: TaskFilters) => void; open: (id: string) => void;
}) {
  const { t, label, count, short, exactStamp } = useAgentsLocale();
  const [sort, setSort] = useState({ column: 6, descending: true });
  const [paging, setPaging] = useState({ key: '', page: 0 });
  const counts = suppliedTaskCounts(records);
  const search = filters.search.trim().toLocaleLowerCase();
  const columns = [
    { name: 'Reference', value: (row: TaskRecord) => shortId(row.id) },
    { name: 'Type', value: (row: TaskRecord) => label(row.kind) },
    { name: 'Status', value: (row: TaskRecord) => label(row.state), render: (row: TaskRecord) => <span className={taskTone(row.state)}>{label(row.state)}</span> },
    { name: 'Priority', value: (row: TaskRecord) => label(row.priority) },
    { name: 'Backend', value: (row: TaskRecord) => label(row.backend ?? 'unknown') },
    { name: 'Attempts', value: (row: TaskRecord) => row.attempts, render: (row: TaskRecord) => count(row.attempts) },
    { name: 'Retained task time', value: (row: TaskRecord) => {
      const timestamp = taskTimestamp(row);
      return timestamp ? Date.parse(timestamp.at) : null;
    }, render: (row: TaskRecord) => {
      const timestamp = taskTimestamp(row);
      if (!timestamp) return t('Unavailable');
      const { at, kind, shortKind } = timestamp;
      return <details className="agents-evidence">
        <summary>{short(at, false)} · {short(at, true)} <span className="agents-timestamp-kind">· {t(shortKind)}</span></summary>
        <div>{t(kind)} · <time dateTime={at}>{exactStamp(at)}</time></div>
      </details>;
    } },
  ];
  const matching = records.filter((row) =>
    (filters.state === 'all' || row.state === filters.state) &&
    (filters.kind === 'all' || row.kind === filters.kind) &&
    (filters.backend === 'all' || (row.backend ?? 'unknown') === filters.backend) &&
    (!filters.completedWindow || (daily && row.state === 'completed' && inTaskWindow(row, daily))) &&
    (!search || [row.id, row.kind, label(row.kind), row.state, label(row.state), label(row.priority),
      row.backend ?? 'unknown', label(row.backend ?? 'unknown')].some((value) => value.toLocaleLowerCase().includes(search))));
  const getValue = columns[sort.column].value;
  const ordered = matching.toSorted((left, right) => {
    const a = getValue(left), b = getValue(right);
    if (a === null || b === null) return Number(a === null) - Number(b === null) || left.id.localeCompare(right.id);
    const order = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
    return (sort.descending ? -order : order) || left.id.localeCompare(right.id);
  });
  const key = JSON.stringify([filters, sort, matching.map((row) => row.id)]);
  const page = paging.key === key ? paging.page : 0;
  const from = page * pageSize;
  const to = Math.min(from + pageSize, ordered.length);
  const filtered = filters.state !== 'all' || filters.kind !== 'all' || filters.backend !== 'all' || Boolean(search) || filters.completedWindow;
  const apply = (next: Partial<TaskFilters>) => {
    setPaging({ key: '', page: 0 });
    change({ ...filters, ...next });
  };
  return <>
    <div role="group" aria-label={t('Status')} className="agents-buttons">
      {(['all', ...taskStates] as const).map((state) => <button key={state} className="btn btn-small" type="button"
        aria-pressed={filters.state === state} onClick={() => apply({ state, completedWindow: false })}>
        {state === 'all' ? t('All') : label(state)} <strong>{count(unavailable ? null : state === 'all' ? records.length : counts[state])}</strong>
      </button>)}
    </div>
    <div className="status-filters">
      <label className="status-filter">{t('Search tasks')}<input type="search" placeholder={t('Search tasks')} maxLength={70}
        value={filters.search} onChange={(event) => apply({ search: event.currentTarget.value })} /></label>
      <Select label="Type" value={filters.kind} options={ [['all', t('All task types')], ...taskKinds.map((kind): [string, string] => [kind, label(kind)])] }
        onChange={(kind) => apply({ kind })} />
      <Select label="Backend" value={filters.backend} options={ [['all', t('All backends')], ...[...backends, 'unknown'].map((backend): [string, string] => [backend, label(backend)])] }
        onChange={(backend) => apply({ backend })} />
      {filtered && <button className="btn btn-small" type="button" onClick={() => apply(defaultTaskFilters)}>{t('Reset task filters')}</button>}
    </div>
    {filters.completedWindow && <div className="agents-window-filter status-meta">
      {t('Terminal time · 24 h')} · {daily && <>{exactStamp(daily.from)} – {exactStamp(daily.to)} · {t('Window start inclusive, end exclusive')}</>}
      <button className="btn btn-small" type="button" onClick={() => apply({ completedWindow: false })}>{t('Remove time constraint')}</button>
    </div>}
    {!unavailable && <p className="status-meta">
      {t(filtered ? 'Matching records' : 'Recorded entries')}: {ordered.length > 0 && <>{count(from + 1)}–{count(to)} / </>}{count(ordered.length)}
      {filtered && <> · {t('Recorded entries')}: {count(records.length)}</>}
    </p>}
    {ordered.length ? <>
      <div className="status-table-scroll"><table className="status-table agents-table">
        <thead><tr>{columns.map(({ name }, i) => <th key={name} scope="col" aria-sort={sort.column === i ? sort.descending ? 'descending' : 'ascending' : 'none'}>
          <button type="button" onClick={() => { setSort({ column: i, descending: sort.column === i && !sort.descending }); setPaging({ key: '', page: 0 }); }}>
            {t(name)} <span aria-hidden="true">{i === sort.column ? sort.descending ? '↓' : '↑' : '↕'}</span>
          </button>
        </th>)}</tr></thead>
        <tbody>{ordered.slice(from, to).map((row) => <tr key={row.id} className={selected === row.id ? 'status-selected' : undefined}>
          {columns.map(({ name, value, render }, i) => <td key={name} data-label={t(name)}>{i === 0 ?
            <button type="button" className="status-link" aria-pressed={selected === row.id} onClick={() => open(row.id)}>{value(row)}</button> :
            render?.(row) ?? value(row)}</td>)}
        </tr>)}</tbody>
      </table></div>
      {ordered.length > pageSize && <nav className="status-pagination" aria-label={t('Task Overview')}>
        <button type="button" className="btn btn-small" disabled={page === 0} onClick={() => setPaging({ key, page: page - 1 })}>{t('Previous page')}</button>
        <button type="button" className="btn btn-small" disabled={to === ordered.length} onClick={() => setPaging({ key, page: page + 1 })}>{t('Next page')}</button>
      </nav>}
    </> : <p className="status-empty">{t(unavailable ? 'Collection unavailable' : verifiedEmpty ? 'Verified empty collection' :
      filtered ? 'No matching records' : 'No retained records')}</p>}
  </>;
}
