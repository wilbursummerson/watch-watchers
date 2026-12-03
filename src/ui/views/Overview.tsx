import { useMemo } from 'react'
import { REQUEST_WINDOW_DAYS } from '../../domain/pairings.ts'
import { pairingRecord, useWorkspace, type View } from '../../state/workspace.ts'
import { Badge, Empty, RefLink } from '../common.tsx'
import { NONE, count, day, duration, percent, plural } from '../format.ts'
import { buildKpis, paceOf, refsBySpeed } from '../marketRows.ts'
import { PairingCard } from '../PairingCard.tsx'

const BEST_PAIRINGS = 5
const HOT_REFS = 8

interface Tile {
  label: string
  value: string
  note: string
  view?: View
}

function KpiTile({ label, value, note, view }: Tile) {
  const { go } = useWorkspace()
  const body = (
    <>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className="kpi-note">{note}</span>
    </>
  )
  return view ? (
    <button type="button" className="kpi" onClick={() => go(view)}>
      {body}
    </button>
  ) : (
    <div className="kpi">{body}</div>
  )
}

export function Overview() {
  const { data, pairings, crm } = useWorkspace()
  const kpis = useMemo(() => buildKpis(data), [data])
  const hotRefs = useMemo(() => refsBySpeed(data.refs.values()).slice(0, HOT_REFS), [data])
  const suggested = pairings.filter((pairing) => pairingRecord(crm, pairing.id).stage === 'Suggested')
  const crossGroup = suggested.filter((pairing) => pairing.crossGroup).length

  const tiles: Tile[] = [
    { label: 'Messages parsed', value: count(kpis.messages), note: `Up to ${day(data.asOf)}` },
    { label: 'Groups', value: count(kpis.groups), note: 'Exports loaded', view: 'market' },
    { label: 'Dealers', value: count(kpis.dealers), note: 'Merged across groups', view: 'people' },
    { label: 'Open listings', value: count(kpis.openListings), note: 'Posted in the last 30 days', view: 'inventory' },
    {
      label: 'Open WTB requests',
      value: count(kpis.openRequests),
      note: `Last ${REQUEST_WINDOW_DAYS} days`,
      view: 'pairings',
    },
    {
      label: 'Suggested pairings',
      value: count(suggested.length),
      note: `${count(crossGroup)} cross-group`,
      view: 'pairings',
    },
    {
      label: 'Sold',
      value: count(kpis.sold),
      note: `${percent(kpis.sellThrough)} sell-through of ${plural(kpis.listings, 'listing')}`,
      view: 'market',
    },
    {
      label: 'Median time to sell',
      value: duration(kpis.medianHoursToSell),
      note: `From ${plural(kpis.timedSales, 'firm sale')}`,
      view: 'market',
    },
  ]

  return (
    <div className="stack">
      <header className="view-head">
        <h1>Overview</h1>
      </header>
      <div className="kpis">
        {tiles.map((tile) => (
          <KpiTile key={tile.label} {...tile} />
        ))}
      </div>
      <p className="note">
        Sales come from “sold” and “done” messages. Exports don’t say which post they reply to, so{' '}
        {plural(data.unmatchedSold, 'sold marker')} could not be matched to a listing. Many dealers never post “sold”,
        so true sell-through is higher than shown.
      </p>
      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>Today’s best pairings</h2>
          </div>
          {suggested.length === 0 ? (
            <Empty>
              No suggested pairings. They need WTB requests from the last {REQUEST_WINDOW_DAYS} days, so adding an
              export of a WTB group helps most.
            </Empty>
          ) : (
            <div className="stack">
              {suggested.slice(0, BEST_PAIRINGS).map((pairing) => (
                <PairingCard key={pairing.id} pairing={pairing} compact />
              ))}
            </div>
          )}
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Hot refs</h2>
          </div>
          <p className="note">Fastest selling, from firm sales only. One sale is a hint, not a trend.</p>
          {hotRefs.length === 0 ? (
            <Empty>No sales could be timed yet.</Empty>
          ) : (
            <ul className="list">
              {hotRefs.map((ref) => (
                <li key={ref.ref} className="spread">
                  <span>
                    <RefLink watch={ref} /> <span className="muted">{ref.model || NONE}</span>
                  </span>
                  <span className="row">
                    <span className="muted">{plural(ref.timedSales, 'sale')}</span>
                    <span className="numeric">{duration(ref.medianHoursToSell)}</span>
                    {paceOf(ref.medianHoursToSell) === 'hot' && <Badge tone="good">Hot</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
