import { useMemo, useState } from 'react'
import type { GroupStats, RefStats } from '../../domain/types.ts'
import { useWorkspace } from '../../state/workspace.ts'
import { Badge, Empty, RefLink, Tabs } from '../common.tsx'
import { BarList, PairedBars } from '../charts/BarList.tsx'
import { Sparkline } from '../charts/Sparkline.tsx'
import { DataTable, type Column } from '../DataTable.tsx'
import { NONE, count, day, duration, money, percent, plural, signedPercent } from '../format.ts'
import { SUPPLY_WINDOW_DAYS, paceOf, refsBySpeed, searchRefs, supplyAndDemand, type SupplyRow } from '../marketRows.ts'

const TABS = [
  ['prices', 'Price index'],
  ['speed', 'Time to sell'],
  ['supply', 'Supply vs demand'],
  ['groups', 'Groups'],
] as const
type Tab = (typeof TABS)[number][0]

const CHARTED_REFS = 15

const PRICE_COLUMNS: Column<RefStats>[] = [
  { key: 'ref', header: 'Ref', sort: (r) => r.ref, render: (r) => <RefLink watch={r} /> },
  { key: 'model', header: 'Model', sort: (r) => `${r.brand} ${r.model}`, render: (r) => `${r.brand} ${r.model === r.brand ? '' : r.model}` },
  { key: 'listings', header: 'Listings', numeric: true, sort: (r) => r.listings.length, render: (r) => count(r.listings.length) },
  { key: 'median', header: 'Median ask', numeric: true, sort: (r) => r.medianAsk, render: (r) => money(r.medianAsk) },
  { key: 'min', header: 'Min', numeric: true, sort: (r) => r.minAsk, render: (r) => money(r.minAsk) },
  { key: 'max', header: 'Max', numeric: true, sort: (r) => r.maxAsk, render: (r) => money(r.maxAsk) },
  { key: 'sample', header: 'Asks used', numeric: true, sort: (r) => r.sampleSize, render: (r) => count(r.sampleSize) },
  {
    key: 'sold',
    header: 'Median sold',
    numeric: true,
    sort: (r) => r.medianSold,
    render: (r) => (
      <>
        {money(r.medianSold)} {r.soldCount > 0 && <span className="muted">({count(r.soldCount)})</span>}
      </>
    ),
  },
  { key: 'drops', header: 'Price drops', numeric: true, sort: (r) => r.dropShare, render: (r) => percent(r.dropShare) },
  {
    key: 'trend',
    header: 'Weekly median',
    render: (r) =>
      r.weeklyMedians.length > 1 ? (
        <Sparkline points={r.weeklyMedians} label={`Weekly median ask for ${r.ref}`} />
      ) : (
        <span className="muted">{NONE}</span>
      ),
  },
]

function PriceIndex() {
  const { data, open } = useWorkspace()
  const [query, setQuery] = useState('')
  const rows = useMemo(
    () => searchRefs(data.refs.values(), query).filter((ref) => ref.listings.length > 0),
    [data, query],
  )
  return (
    <section className="card">
      <div className="filters">
        <label className="field">
          Find a ref or model
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      <p className="note">
        Median, min and max use asks from the last 180 days when there are at least 3, otherwise every ask. Prices far
        from the median are left out. The number of sales is in brackets. Click a ref for its asks over time.
      </p>
      <DataTable
        rows={rows}
        columns={PRICE_COLUMNS}
        rowKey={(r) => r.ref}
        onOpen={(r) => open({ kind: 'ref', id: r.ref })}
        initialSort={{ key: 'listings', descending: true }}
        empty="No refs match."
      />
    </section>
  )
}

function TimeToSell() {
  const { data } = useWorkspace()
  const refs = useMemo(() => refsBySpeed(data.refs.values()), [data])
  return (
    <section className="card">
      <div className="card-head">
        <h2>Median time from first post to “sold”</h2>
      </div>
      <p className="note">
        Only sales that clearly belong to one listing are timed. Most refs have one or two, so check the number of sales
        before relying on a figure. Hot is 24 hours or less. Sitting is 7 days or more.
      </p>
      {refs.length === 0 ? (
        <Empty>No sales could be timed yet.</Empty>
      ) : (
        <BarList
          label="Median time to sell by ref, fastest first"
          items={refs.map((ref) => {
            const pace = paceOf(ref.medianHoursToSell)
            const time = duration(ref.medianHoursToSell)
            return {
              key: ref.ref,
              label: (
                <>
                  <RefLink watch={ref} /> <span className="muted">{ref.model}</span>
                </>
              ),
              value: ref.medianHoursToSell,
              display: `${time} · ${plural(ref.timedSales, 'sale')}`,
              badge:
                pace === 'hot' ? (
                  <Badge tone="good">Hot</Badge>
                ) : pace === 'sitting' ? (
                  <Badge tone="warning">Sitting</Badge>
                ) : undefined,
              detail: `${time} median from ${plural(ref.timedSales, 'firm sale')}, ${count(ref.openCount)} open now`,
            }
          })}
        />
      )}
    </section>
  )
}

const SUPPLY_COLUMNS: Column<SupplyRow>[] = [
  { key: 'ref', header: 'Ref', sort: (r) => r.stats.ref, render: (r) => <RefLink watch={r.stats} /> },
  { key: 'model', header: 'Model', sort: (r) => r.stats.model, render: (r) => r.stats.model },
  { key: 'supply', header: 'WTS', numeric: true, sort: (r) => r.supply, render: (r) => count(r.supply) },
  { key: 'demand', header: 'WTB', numeric: true, sort: (r) => r.demand, render: (r) => count(r.demand) },
  { key: 'gap', header: 'WTB minus WTS', numeric: true, sort: (r) => r.demand - r.supply, render: (r) => count(r.demand - r.supply) },
  { key: 'open', header: 'Open now', numeric: true, sort: (r) => r.stats.openCount, render: (r) => count(r.stats.openCount) },
  {
    key: 'state',
    header: 'Supply',
    sort: (r) => (r.undersupplied ? 0 : 1),
    render: (r) => (r.undersupplied ? <Badge tone="warning">Undersupplied</Badge> : <span className="muted">{NONE}</span>),
  },
]

function SupplyDemand() {
  const { data, open } = useWorkspace()
  const rows = useMemo(() => supplyAndDemand(data), [data])
  const wanted = rows.filter((row) => row.demand > 0)
  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <h2>Refs people asked for, last {SUPPLY_WINDOW_DAYS} days</h2>
        </div>
        <p className="note">
          Counts WTB requests that name a ref. Groups that ban WTB posts make demand look low, so add an export of the
          matching WTB group for a fair picture.
        </p>
        {wanted.length === 0 ? (
          <Empty>No WTB request named a ref in this period.</Empty>
        ) : (
          <PairedBars
            label="WTS listings and WTB requests per ref"
            names={['WTS', 'WTB']}
            items={wanted.slice(0, CHARTED_REFS).map((row) => ({
              key: row.stats.ref,
              label: <RefLink watch={row.stats} />,
              a: row.supply,
              b: row.demand,
            }))}
          />
        )}
      </section>
      <section className="card">
        <div className="card-head">
          <h2>Every ref</h2>
        </div>
        <DataTable
          rows={rows}
          columns={SUPPLY_COLUMNS}
          rowKey={(r) => r.stats.ref}
          onOpen={(r) => open({ kind: 'ref', id: r.stats.ref })}
          initialSort={{ key: 'gap', descending: true }}
          empty="No refs were posted or wanted in this period."
        />
      </section>
    </div>
  )
}

const GROUP_COLUMNS: Column<GroupStats>[] = [
  { key: 'name', header: 'Group', sort: (g) => g.name, render: (g) => g.name },
  { key: 'messages', header: 'Messages', numeric: true, sort: (g) => g.messages, render: (g) => count(g.messages) },
  { key: 'dealers', header: 'Dealers', numeric: true, sort: (g) => g.dealers, render: (g) => count(g.dealers) },
  { key: 'listings', header: 'Listings', numeric: true, sort: (g) => g.listings, render: (g) => count(g.listings) },
  { key: 'open', header: 'Open', numeric: true, sort: (g) => g.open, render: (g) => count(g.open) },
  { key: 'wanted', header: 'WTB', numeric: true, sort: (g) => g.wanted, render: (g) => count(g.wanted) },
  { key: 'median', header: 'Median ask', numeric: true, sort: (g) => g.medianAsk, render: (g) => money(g.medianAsk) },
  { key: 'versus', header: 'Avg vs ref median', numeric: true, sort: (g) => g.avgVsMedian, render: (g) => signedPercent(g.avgVsMedian) },
  { key: 'sold', header: 'Sold', numeric: true, sort: (g) => g.sold, render: (g) => count(g.sold) },
  { key: 'through', header: 'Sell-through', numeric: true, sort: (g) => g.sellThrough, render: (g) => percent(g.sellThrough) },
  { key: 'last', header: 'Last message', numeric: true, sort: (g) => g.lastMessage, render: (g) => day(g.lastMessage) },
]

function Groups() {
  const { data, open } = useWorkspace()
  return (
    <section className="card">
      <p className="note">
        {data.groups.length === 1 && 'Only one group is loaded, so there is nothing to compare yet. '}
        Median ask reflects which watches a group trades. “Avg vs ref median” compares like with like.
      </p>
      <DataTable
        rows={data.groups}
        columns={GROUP_COLUMNS}
        rowKey={(g) => g.name}
        onOpen={(g) => open({ kind: 'group', id: g.name })}
        initialSort={{ key: 'messages', descending: true }}
        empty="No groups loaded."
      />
    </section>
  )
}

export function Market() {
  const [tab, setTab] = useState<Tab>('prices')
  return (
    <div className="stack">
      <header className="view-head">
        <div>
          <h1>Market</h1>
          <p>What each ref asks, sells for and how fast it moves, from every group you have loaded.</p>
        </div>
        <Tabs label="Market data sections" options={TABS} value={tab} onChange={setTab} />
      </header>
      {tab === 'prices' && <PriceIndex />}
      {tab === 'speed' && <TimeToSell />}
      {tab === 'supply' && <SupplyDemand />}
      {tab === 'groups' && <Groups />}
    </div>
  )
}
