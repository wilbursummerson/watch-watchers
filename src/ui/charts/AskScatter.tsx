import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Listing, ListingStatus } from '../../domain/types.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { Empty } from '../common.tsx'
import { askText, day, money, plural } from '../format.ts'
import { extent, linearScale, nearestIndex, padTime, timeTicks, valueTicks, type Domain } from './scale.ts'
import { useWidth } from './useWidth.ts'

const HEIGHT = 260
const MARGIN = { top: 12, right: 12, bottom: 28, left: 60 }
const TIP_WIDTH = 190
const TIP_GAP = 14

const STATUS_LABELS: Record<ListingStatus, string> = { sold: 'Sold', open: 'Open', stale: 'Stale' }
const STATUSES: ListingStatus[] = ['sold', 'open', 'stale']

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

function Dot({ status, x, y, active = false }: { status: ListingStatus; x: number; y: number; active?: boolean }) {
  const radius = active ? 7 : 5
  if (status === 'sold') {
    return <circle cx={x} cy={y} r={radius} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
  }
  return (
    <circle
      cx={x}
      cy={y}
      r={radius - 1}
      fill="var(--surface)"
      stroke={status === 'open' ? 'var(--series-1)' : 'var(--axis)'}
      strokeWidth={2}
    />
  )
}

function Legend({ statuses }: { statuses: ListingStatus[] }) {
  return (
    <div className="legend">
      {statuses.map((status) => (
        <span key={status} className="legend-item">
          <svg width={14} height={14} aria-hidden="true">
            <Dot status={status} x={7} y={7} />
          </svg>
          {STATUS_LABELS[status]}
        </span>
      ))}
    </div>
  )
}

interface Point {
  listing: Listing
  ask: number
  x: number
  y: number
}

function layout(listings: Listing[], width: number) {
  const priced = listings
    .flatMap((listing) => (listing.price && !listing.priceSuspect ? [{ listing, ask: listing.price.gbp }] : []))
    .sort((a, b) => a.listing.lastPosted - b.listing.lastPosted)
  const times = extent(priced.map(({ listing }) => listing.lastPosted))
  const asks = extent(priced.map(({ ask }) => ask))
  if (!times || !asks) return null

  const yTicks = valueTicks(asks)
  const yDomain: Domain = [yTicks[0] ?? 0, yTicks[yTicks.length - 1] ?? 1]
  const xDomain = padTime(times)
  const x = linearScale(xDomain, [MARGIN.left, Math.max(MARGIN.left + 1, width - MARGIN.right)])
  const y = linearScale(yDomain, [HEIGHT - MARGIN.bottom, MARGIN.top])
  const points: Point[] = priced.map(({ listing, ask }) => ({ listing, ask, x: x(listing.lastPosted), y: y(ask) }))
  return { points, x, y, yTicks, xTicks: timeTicks(xDomain, width < 420 ? 3 : 5) }
}

function Tip({ point, width }: { point: Point; width: number }) {
  const { listing } = point
  const onRight = point.x + TIP_GAP + TIP_WIDTH <= width
  const left = onRight ? point.x + TIP_GAP : Math.max(0, point.x - TIP_GAP - TIP_WIDTH)
  const below = point.y < HEIGHT / 2
  return (
    <div
      className="chart-tip"
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        boxSizing: 'border-box',
        width: TIP_WIDTH,
        left,
        top: below ? point.y : undefined,
        bottom: below ? undefined : HEIGHT - point.y,
      }}
    >
      <strong>{askText(listing.price)}</strong>
      <div>
        {listing.status === 'sold' && listing.soldConfidence === 'likely' ? 'Likely sold' : STATUS_LABELS[listing.status]}
        {listing.year ? `, ${listing.year} watch` : ''}
      </div>
      <div className="muted">Last posted {day(listing.lastPosted)}</div>
    </div>
  )
}

const KEY_STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }

export function AskScatter({ listings }: { listings: Listing[] }) {
  const { open } = useWorkspace()
  const [holder, width] = useWidth<HTMLDivElement>()
  const [activeId, setActiveId] = useState<string | null>(null)
  const chart = useMemo(() => layout(listings, width), [listings, width])

  if (!chart) {
    return (
      <div ref={holder} className="chart">
        <Empty>No usable asks to plot for this ref.</Empty>
      </div>
    )
  }

  const { points, x, y, xTicks, yTicks } = chart
  const activeIndex = points.findIndex((point) => point.listing.id === activeId)
  const active = points[activeIndex]
  const leftOut = listings.length - points.length
  const spansMonths = (xTicks[1] ?? 0) - (xTicks[0] ?? 0) > 27 * 86_400_000
  const tickLabel = spansMonths ? monthFormat : dayFormat

  const select = (index: number) => setActiveId(points[index]?.listing.id ?? null)
  const nearest = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return nearestIndex(points, event.clientX - box.left, event.clientY - box.top)
  }
  const openPoint = (index: number) => {
    const point = points[index]
    if (point) open({ kind: 'listing', id: point.listing.id })
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key]
    if (step !== undefined) {
      event.preventDefault()
      select(Math.min(points.length - 1, Math.max(0, activeIndex + step)))
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      openPoint(activeIndex)
    }
  }

  return (
    <div>
      <Legend statuses={STATUSES.filter((status) => points.some((point) => point.listing.status === status))} />
      <div ref={holder} className="chart" style={{ position: 'relative' }}>
        <svg
          width={width}
          height={HEIGHT}
          tabIndex={0}
          role="group"
          aria-label={`Asks over time, ${plural(points.length, 'listing')}. Use the arrow keys to move between points and Enter to open one.`}
          style={{ display: 'block', cursor: 'pointer' }}
          onPointerMove={(event) => select(nearest(event))}
          onPointerLeave={() => setActiveId(null)}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            // Enter on the focused chart is handled in onKeyDown, so this is always a pointer.
            openPoint(nearestIndex(points, event.clientX - box.left, event.clientY - box.top))
          }}
          onFocus={(event) => {
            if (event.currentTarget.matches(':focus-visible') && !active) select(points.length - 1)
          }}
          onBlur={() => setActiveId(null)}
          onKeyDown={onKeyDown}
        >
          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                className="gridline"
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--line)"
              />
              <text className="axis-text" x={MARGIN.left - 8} y={y(tick)} dy="0.32em" textAnchor="end">
                {money(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <text key={tick} className="axis-text" x={x(tick)} y={HEIGHT - 8} textAnchor="middle">
              {tickLabel.format(tick)}
            </text>
          ))}
          {points.map((point) => (
            <Dot key={point.listing.id} status={point.listing.status} x={point.x} y={point.y} />
          ))}
          {active && <Dot status={active.listing.status} x={active.x} y={active.y} active />}
        </svg>
        {active && <Tip point={active} width={width} />}
        <span role="status" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
          {active &&
            `${askText(active.listing.price)}, ${STATUS_LABELS[active.listing.status]}, last posted ${day(active.listing.lastPosted)}`}
        </span>
      </div>
      {leftOut > 0 && (
        <p className="note">{plural(leftOut, 'listing')} left out: no price, or a price far from the median.</p>
      )}
    </div>
  )
}
