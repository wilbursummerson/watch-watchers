import { useState, type ReactNode } from 'react'
import { Empty } from '../common.tsx'
import { count } from '../format.ts'

/** Zero draws nothing. Any other value keeps a sliver, so it never looks like zero. */
function barWidth(value: number, largest: number): string {
  return value <= 0 || largest <= 0 ? '0' : `max(3px, ${((value / largest) * 100).toFixed(2)}%)`
}

const largestOf = (values: number[]) => values.reduce((most, value) => Math.max(most, value), 0)

interface BarItem {
  key: string
  label: ReactNode
  value: number
  display: string
  badge?: ReactNode
  detail: string
}

export function BarList({ items, label }: { items: BarItem[]; label: string }) {
  const [active, setActive] = useState<string | null>(null)
  const largest = largestOf(items.map((item) => item.value))
  if (items.length === 0) return <Empty>Nothing to show yet.</Empty>
  return (
    <div className="bars" role="list" aria-label={label}>
      {items.map((item) => (
        <div
          key={item.key}
          className="bar-row"
          role="listitem"
          style={{ position: 'relative' }}
          onPointerEnter={() => setActive(item.key)}
          onPointerLeave={() => setActive(null)}
        >
          <span>{item.label}</span>
          <span
            className="bar-track"
            role="img"
            tabIndex={0}
            aria-label={`${item.display}. ${item.detail}`}
            onFocus={() => setActive(item.key)}
            onBlur={() => setActive(null)}
          >
            <span className="bar-fill" style={{ display: 'block', width: barWidth(item.value, largest) }} />
          </span>
          <span className="row">
            <span className="numeric">{item.display}</span>
            {item.badge}
          </span>
          {active === item.key && (
            <div
              className="chart-tip"
              style={{ position: 'absolute', right: 0, top: '100%', zIndex: 2, pointerEvents: 'none' }}
            >
              <strong>{item.display}</strong>
              <div className="muted">{item.detail}</div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

interface PairedItem {
  key: string
  label: ReactNode
  a: number
  b: number
}

/** Two counts per row on one shared scale. Every value is printed, so no tooltip is needed. */
export function PairedBars({ items, names, label }: { items: PairedItem[]; names: [string, string]; label: string }) {
  const largest = largestOf(items.flatMap((item) => [item.a, item.b]))
  if (items.length === 0) return <Empty>Nothing to show yet.</Empty>
  return (
    <div>
      <div className="legend">
        {names.map((name, index) => (
          <span key={name} className="legend-item">
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: 10,
                height: 10,
                borderRadius: 2,
                background: index === 0 ? 'var(--series-1)' : 'var(--series-2)',
              }}
            />
            {name}
          </span>
        ))}
      </div>
      <div className="bars" role="list" aria-label={label}>
        {items.map((item) => (
          <div key={item.key} className="bar-row" role="listitem">
            <span>{item.label}</span>
            <span
              role="img"
              aria-label={`${names[0]} ${count(item.a)}, ${names[1]} ${count(item.b)}`}
              title={`${names[0]}: ${count(item.a)}\n${names[1]}: ${count(item.b)}`}
              style={{ display: 'grid', gap: 2 }}
            >
              <span className="bar-track">
                <span className="bar-fill" style={{ display: 'block', width: barWidth(item.a, largest) }} />
              </span>
              <span className="bar-track">
                <span className="bar-fill second" style={{ display: 'block', width: barWidth(item.b, largest) }} />
              </span>
            </span>
            <span className="numeric" aria-hidden="true">
              {count(item.a)} / {count(item.b)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
