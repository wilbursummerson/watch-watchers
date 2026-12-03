import { useMemo, useState, type ReactNode } from 'react'
import { Empty } from './common.tsx'
import { count } from './format.ts'

export interface Column<Row> {
  key: string
  header: string
  /** Sort value. Blank values always go last. Leave out for unsortable columns. */
  sort?: (row: Row) => string | number | null
  render: (row: Row) => ReactNode
  numeric?: boolean
}

interface Props<Row> {
  rows: Row[]
  columns: Column<Row>[]
  rowKey: (row: Row) => string
  onOpen?: (row: Row) => void
  initialSort: { key: string; descending: boolean }
  empty: string
}

const PAGE_SIZE = 50

export function compareValues(a: string | number | null, b: string | number | null, descending: boolean): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  const order = typeof a === 'string' || typeof b === 'string' ? String(a).localeCompare(String(b)) : a - b
  return descending ? -order : order
}

export function DataTable<Row>({ rows, columns, rowKey, onOpen, initialSort, empty }: Props<Row>) {
  const [sort, setSort] = useState(initialSort)
  const [page, setPage] = useState(0)

  const sorted = useMemo(() => {
    const value = columns.find((column) => column.key === sort.key)?.sort
    return value ? [...rows].sort((a, b) => compareValues(value(a), value(b), sort.descending)) : rows
  }, [rows, columns, sort])

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = sorted.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE)

  if (rows.length === 0) return <Empty>{empty}</Empty>
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {columns.map((column) => {
                const active = sort.key === column.key
                return (
                  <th
                    key={column.key}
                    className={column.numeric ? 'numeric' : undefined}
                    aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : undefined}
                  >
                    {column.sort ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSort({ key: column.key, descending: active ? !sort.descending : Boolean(column.numeric) })
                          setPage(0)
                        }}
                      >
                        {column.header}
                        <span aria-hidden="true">{active ? (sort.descending ? ' ↓' : ' ↑') : ''}</span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr
                key={rowKey(row)}
                className={onOpen ? 'clickable' : undefined}
                tabIndex={onOpen ? 0 : undefined}
                onClick={onOpen && (() => onOpen(row))}
                onKeyDown={onOpen && ((event) => event.key === 'Enter' && onOpen(row))}
              >
                {columns.map((column) => (
                  <td key={column.key} className={column.numeric ? 'numeric' : undefined}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="pager">
          <button type="button" className="button" disabled={current === 0} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span>
            {count(current * PAGE_SIZE + 1)}–{count(Math.min(sorted.length, (current + 1) * PAGE_SIZE))} of{' '}
            {count(sorted.length)}
          </span>
          <button type="button" className="button" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </div>
      )}
    </>
  )
}
