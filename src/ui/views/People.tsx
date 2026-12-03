import { useMemo, useState } from 'react'
import { unique } from '../../domain/stats.ts'
import type { Dealer, PricePosition } from '../../domain/types.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { Badge, Link } from '../common.tsx'
import { DataTable, type Column } from '../DataTable.tsx'
import { NONE, ago, count, duration, percent, plural, signedPercent } from '../format.ts'

const POSITIONS: PricePosition[] = ['Cheap', 'Fair', 'Premium']
const POSITION_TONE = { Cheap: 'good', Fair: 'neutral', Premium: 'warning' } as const

/** Sorts buyers above sellers. Dealers who only buy rank by how much they ask for. */
function buyShare(dealer: Dealer): number | null {
  if (dealer.requests.length + dealer.listings.length === 0) return null
  return dealer.requests.length / Math.max(dealer.listings.length, 0.5)
}

function positionCell(dealer: Dealer) {
  if (!dealer.position) return <span className="muted">{NONE}</span>
  const compared = dealer.listings.filter((l) => l.vsMedian !== null).length
  return (
    <span title={`Average over ${plural(compared, 'listing')} with a ref median`}>
      <Badge tone={POSITION_TONE[dealer.position]}>{dealer.position}</Badge> {signedPercent(dealer.avgVsMedian)}
    </span>
  )
}

function buildColumns(asOf: number, tagsOf: (key: string) => string[]): Column<Dealer>[] {
  return [
    {
      key: 'name',
      header: 'Dealer',
      sort: (d) => d.name,
      render: (d) => (
        <>
          <strong>{d.name}</strong>
          {tagsOf(d.key).map((tag) => (
            <span key={tag}>
              {' '}
              <Badge tone="accent">{tag}</Badge>
            </span>
          ))}
        </>
      ),
    },
    {
      key: 'groups',
      header: 'Groups',
      sort: (d) => d.groups.length,
      render: (d) =>
        d.groups.map((group, index) => (
          <span key={group}>
            {index > 0 && ', '}
            <Link to={{ kind: 'group', id: group }}>{group}</Link>
          </span>
        )),
    },
    {
      key: 'listings',
      header: 'Listings',
      numeric: true,
      sort: (d) => d.listings.length,
      render: (d) => count(d.listings.length),
    },
    { key: 'sold', header: 'Sold', numeric: true, sort: (d) => d.soldCount, render: (d) => count(d.soldCount) },
    {
      key: 'sellThrough',
      header: 'Sell-through',
      numeric: true,
      sort: (d) => d.sellThrough,
      render: (d) => percent(d.sellThrough),
    },
    {
      key: 'timeToSell',
      header: 'Median time to sell',
      numeric: true,
      sort: (d) => d.medianHoursToSell,
      render: (d) =>
        d.medianHoursToSell === null ? (
          NONE
        ) : (
          <>
            {duration(d.medianHoursToSell)} <span className="muted">({plural(d.timedSales, 'sale')})</span>
          </>
        ),
    },
    { key: 'position', header: 'Price position', sort: (d) => d.avgVsMedian, render: positionCell },
    {
      key: 'brands',
      header: 'Top brands',
      sort: (d) => d.topBrands[0] ?? null,
      render: (d) => d.topBrands.join(', ') || NONE,
    },
    {
      key: 'lastSeen',
      header: 'Last active',
      numeric: true,
      sort: (d) => d.lastSeen,
      render: (d) => ago(d.lastSeen, asOf),
    },
    {
      key: 'ratio',
      header: 'Buy / sell',
      numeric: true,
      sort: buyShare,
      render: (d) => (
        <span title={`${plural(d.requests.length, 'WTB request')}, ${plural(d.listings.length, 'listing')}`}>
          {count(d.requests.length)} / {count(d.listings.length)}
        </span>
      ),
    },
  ]
}

export function People() {
  const { data, crm, open } = useWorkspace()
  const [text, setText] = useState('')
  const [tag, setTag] = useState('')
  const [position, setPosition] = useState('')

  const dealers = useMemo(() => [...data.dealers.values()], [data])
  const tags = useMemo(() => unique(Object.values(crm.dealers).flatMap((record) => record.tags)).sort(), [crm.dealers])
  const columns = useMemo(
    () => buildColumns(data.asOf, (key) => crm.dealers[key]?.tags ?? []),
    [data.asOf, crm.dealers],
  )
  const rows = useMemo(() => {
    const wanted = text.trim().toLowerCase()
    return dealers.filter((dealer) => {
      const own = crm.dealers[dealer.key]?.tags ?? []
      if (tag && !own.includes(tag)) return false
      if (position && dealer.position !== position) return false
      return [dealer.name, ...own].some((value) => value.toLowerCase().includes(wanted))
    })
  }, [dealers, crm.dealers, text, tag, position])

  return (
    <>
      <div className="view-head">
        <div>
          <h1>Dealers</h1>
          <p>Everyone posting in your groups, merged across groups, with how they price and how often they sell.</p>
        </div>
        <span className="pill">
          {rows.length === dealers.length
            ? plural(dealers.length, 'dealer')
            : `${count(rows.length)} of ${plural(dealers.length, 'dealer')}`}
        </span>
      </div>
      <div className="filters filter-bar">
        <label className="field">
          Name or tag
          <input type="search" value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <label className="field">
          Tag
          <select value={tag} onChange={(event) => setTag(event.target.value)}>
            <option value="">All tags</option>
            {tags.map((option) => (
              <option key={option}>{option}</option>
            ))}
            {tag && !tags.includes(tag) && <option>{tag}</option>}
          </select>
        </label>
        <label className="field">
          Price position
          <select value={position} onChange={(event) => setPosition(event.target.value)}>
            <option value="">Any</option>
            {POSITIONS.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="card">
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(dealer) => dealer.key}
          onOpen={(dealer) => open({ kind: 'dealer', id: dealer.key })}
          initialSort={{ key: 'listings', descending: true }}
          empty="No dealers match these filters."
        />
      </div>
      <p className="note">
        Sold counts come from “sold” messages matched to a dealer’s listings, so dealers who never post “sold” show a low
        sell-through. Time to sell uses only sales where the watch is certain.
      </p>
    </>
  )
}
