import { useMemo, type ReactNode } from 'react'
import { REQUEST_WINDOW_DAYS } from '../../domain/pairings.ts'
import { DAY } from '../../domain/stats.ts'
import type { Pairing } from '../../domain/types.ts'
import { dealerOf, pairingRecord, useWorkspace, type View } from '../../state/workspace.ts'
import { Badge, DealerLink, Empty, Link, RefLink } from '../common.tsx'
import { Sparkline } from '../charts/Sparkline.tsx'
import {
  NONE,
  ago,
  askText,
  buyerMessage,
  count,
  dateTime,
  duration,
  money,
  percent,
  plural,
  sellerMessage,
  setLabel,
  shortWatch,
  signedMoney,
  signedPercent,
  whatsAppLink,
} from '../format.ts'
import {
  MOVING_WEEKS,
  budgetSpread,
  buildKpis,
  groupActivity,
  movingRefs,
  paceOf,
  refsBySpeed,
  supplyAndDemand,
} from '../marketRows.ts'

const BEST_DEALS = 6
const SIDE_ROWS = 5
const ACTIVITY_DAYS = 7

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

const RING_RADIUS = 23
const RING = 2 * Math.PI * RING_RADIUS

function ScoreRing({ score }: { score: number }) {
  return (
    <div className="score-ring" role="img" aria-label={`Match score ${score} out of 100`}>
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r={RING_RADIUS} fill="none" stroke="var(--surface-2)" strokeWidth="5" />
        <circle
          cx="28"
          cy="28"
          r={RING_RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${((score / 100) * RING).toFixed(1)} ${RING.toFixed(1)}`}
          transform="rotate(-90 28 28)"
        />
      </svg>
      <span aria-hidden="true">{score}</span>
    </div>
  )
}

function MessageLink({ label, phone, text, primary }: { label: string; phone: string | null; text: string; primary?: boolean }) {
  const link = whatsAppLink(phone, text)
  if (!link) return null
  return (
    <a className={`button button-large${primary ? ' button-primary' : ''}`} href={link} target="_blank" rel="noreferrer">
      {label}
    </a>
  )
}

function DealCard({ pairing }: { pairing: Pairing }) {
  const { data, open } = useWorkspace()
  const { listing, request } = pairing
  const buyer = dealerOf(data, request.dealerKey)
  const seller = dealerOf(data, listing.dealerKey)
  const details = [
    listing.year,
    listing.set ? setLabel(listing.set).toLowerCase() : null,
    listing.unworn ? 'unworn' : null,
    listing.vsMedian === null ? null : `${signedPercent(listing.vsMedian)} vs ref median`,
    `posted ${ago(listing.lastPosted, data.asOf)}`,
  ].filter(Boolean)
  return (
    <article className="deal">
      <ScoreRing score={pairing.score} />
      <div className="deal-body">
        <div className="deal-title">
          <RefLink watch={listing} />
          <span>{listing.model === listing.brand ? listing.brand : listing.model}</span>
          <Badge tone={pairing.match === 'exact' ? 'accent' : 'neutral'}>
            {pairing.match === 'exact' ? 'Exact ref' : `Wanted ${shortWatch(pairing.target)}`}
          </Badge>
          {pairing.crossGroup && (
            <Badge title="Buyer and seller share no loaded group, so they probably can’t see each other’s posts">
              Different groups
            </Badge>
          )}
        </div>
        <p className="deal-route">
          <DealerLink id={request.dealerKey} /> wants it in {request.groups[0]} ·{' '}
          <DealerLink id={listing.dealerKey} /> is selling in {listing.groups[0]}
        </p>
        <p className="note">{details.join(' · ')}</p>
      </div>
      <dl className="deal-figures">
        <dt>Ask</dt>
        <dt>Budget</dt>
        <dt>{pairing.marginBasis === 'median' ? 'vs median' : 'Spread'}</dt>
        <dd>{askText(listing.price)}</dd>
        <dd>{request.budget ? money(request.budget.gbp) : 'Not given'}</dd>
        <dd className={pairing.margin !== null && pairing.margin > 0 ? 'text-good' : undefined}>
          {signedMoney(pairing.margin)}
        </dd>
      </dl>
      <div className="deal-actions">
        <MessageLink label="Message seller" phone={seller.phone} text={sellerMessage(listing)} primary />
        <MessageLink label="Message buyer" phone={buyer.phone} text={buyerMessage(pairing)} />
        <button type="button" className="button button-large" onClick={() => open({ kind: 'pairing', id: pairing.id })}>
          Details
        </button>
      </div>
    </article>
  )
}

function SidePanel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        {note && <span className="note">{note}</span>}
      </div>
      {children}
    </section>
  )
}

function MovingRefs() {
  const { data } = useWorkspace()
  const rows = useMemo(() => movingRefs(data).slice(0, SIDE_ROWS), [data])
  return (
    <SidePanel title="Moving refs" note={`Weekly median ask, ${MOVING_WEEKS} weeks`}>
      {rows.length === 0 ? (
        <Empty>Not enough repeat asks yet to show a trend.</Empty>
      ) : (
        rows.map(({ stats, points, change }) => (
          <div key={stats.ref} className="side-row">
            <span className="side-row-text">
              <RefLink watch={stats} />
              <span className="muted">{stats.model}</span>
            </span>
            <Sparkline points={points} label={`Weekly median ask for ${stats.ref}`} />
            <span className="side-figure">
              {money(stats.medianAsk)}
              <small className={change < 0 ? 'text-below' : change > 0 ? 'text-above' : 'muted'}>
                {signedPercent(change)}
              </small>
            </span>
          </div>
        ))
      )}
    </SidePanel>
  )
}

function WantedNotOffered() {
  const { data } = useWorkspace()
  const rows = useMemo(
    () => supplyAndDemand(data, REQUEST_WINDOW_DAYS).filter((row) => row.undersupplied).slice(0, SIDE_ROWS),
    [data],
  )
  const most = Math.max(1, ...rows.map((row) => row.demand + row.supply))
  return (
    <SidePanel title="Wanted, not on offer" note={`Last ${REQUEST_WINDOW_DAYS} days`}>
      <p className="note">More requests than listings. Source one of these and a buyer is waiting.</p>
      {rows.length === 0 ? (
        <Empty>Every ref asked for recently is on offer somewhere.</Empty>
      ) : (
        <>
          {rows.map((row) => (
            <div key={row.stats.ref} className="side-row">
              <span className="side-row-text">
                <RefLink watch={row.stats} />
                <span className="muted">{row.stats.model}</span>
              </span>
              <span className="meter" aria-hidden="true">
                <span className="meter-want" style={{ width: `${(row.demand / most) * 100}%` }} />
                <span className="meter-have" style={{ width: `${(row.supply / most) * 100}%` }} />
              </span>
              <span className="side-figure" title={`${plural(row.demand, 'request')}, ${plural(row.supply, 'listing')}`}>
                {count(row.demand)} / {count(row.supply)}
              </span>
            </div>
          ))}
          <p className="legend" style={{ marginTop: 10 }}>
            <span className="legend-item">
              <span className="key meter-want" /> Wanted
            </span>
            <span className="legend-item">
              <span className="key meter-have" /> Listed
            </span>
          </p>
        </>
      )}
    </SidePanel>
  )
}

function SellingFastest() {
  const { data } = useWorkspace()
  const rows = useMemo(() => refsBySpeed(data.refs.values()).slice(0, SIDE_ROWS), [data])
  return (
    <SidePanel title="Selling fastest" note="Firm sales only">
      {rows.length === 0 ? (
        <Empty>No sales could be timed yet.</Empty>
      ) : (
        rows.map((ref) => (
          <div key={ref.ref} className="side-row">
            <span className="side-row-text">
              <RefLink watch={ref} />
              <span className="muted">{plural(ref.timedSales, 'sale')}</span>
            </span>
            {paceOf(ref.medianHoursToSell) === 'hot' ? <Badge tone="good">Hot</Badge> : <span />}
            <span className="side-figure">{duration(ref.medianHoursToSell)}</span>
          </div>
        ))
      )}
    </SidePanel>
  )
}

function GroupsThisWeek() {
  const { data } = useWorkspace()
  const rows = useMemo(() => groupActivity(data, ACTIVITY_DAYS), [data])
  const most = Math.max(1, ...rows.map((row) => row.listings))
  return (
    <SidePanel title="Groups this week" note="Listings · requests">
      {rows.map((row) => (
        <div key={row.name} className="side-row">
          <span className="side-row-text">
            <Link to={{ kind: 'group', id: row.name }}>{row.name}</Link>
          </span>
          <span className="meter" aria-hidden="true">
            <span className="meter-plain" style={{ width: `${(row.listings / most) * 100}%` }} />
          </span>
          <span className="side-figure">
            {count(row.listings)} · {count(row.requests)}
          </span>
        </div>
      ))}
    </SidePanel>
  )
}

export function Overview() {
  const { data, pairings, crm, go } = useWorkspace()
  const kpis = useMemo(() => buildKpis(data), [data])
  const suggested = pairings.filter((pairing) => pairingRecord(crm, pairing.id).stage === 'Suggested')
  const spread = budgetSpread(suggested)
  const firm = data.listings.filter((l) => l.status === 'sold' && l.soldConfidence === 'firm').length
  const withBudget = data.requests.filter((r) => r.budget && data.asOf - r.at <= REQUEST_WINDOW_DAYS * DAY).length

  const tiles: Tile[] = [
    { label: 'Open stock', value: count(kpis.openListings), note: 'Posted in the last 30 days', view: 'inventory' },
    {
      label: 'Live WTB requests',
      value: count(kpis.openRequests),
      note: `${count(withBudget)} named a budget`,
      view: 'pairings',
    },
    {
      label: 'Sold',
      value: count(kpis.sold),
      note: `${count(firm)} firm · ${percent(kpis.sellThrough)} sell-through`,
      view: 'market',
    },
    {
      label: 'Median time to sell',
      value: duration(kpis.medianHoursToSell),
      note: `From ${plural(kpis.timedSales, 'firm sale')}`,
      view: 'market',
    },
    {
      label: 'Spread on these deals',
      value: spread.deals === 0 ? NONE : money(spread.total),
      note: `Budget minus ask, ${plural(spread.deals, 'deal')}`,
      view: 'pairings',
    },
  ]

  return (
    <>
      <header className="view-head">
        <div>
          <p className="eyebrow">Data to {dateTime(data.asOf)}</p>
          <h1 style={{ marginTop: 8 }}>
            {suggested.length === 0
              ? 'No new deals to suggest yet'
              : `${plural(suggested.length, 'deal')} worth a message`}
          </h1>
          <p>Buyers matched to stock across your groups, ranked by fit, price and how fresh the listing is.</p>
        </div>
        <div className="pills">
          <span className="pill">{plural(data.groups.length, 'group')}</span>
          <span className="pill">{plural(data.dealers.size, 'dealer')}</span>
          <span className="pill">{plural(data.messages.length, 'message')}</span>
        </div>
      </header>

      <div className="kpis">
        {tiles.map((tile) => (
          <KpiTile key={tile.label} {...tile} />
        ))}
      </div>

      <div className="today">
        <section className="today-main" aria-labelledby="deals-heading">
          <div className="spread">
            <h2 id="deals-heading">Deals to make today</h2>
            <button type="button" className="link" onClick={() => go('pairings')}>
              Open the deal board
            </button>
          </div>
          {suggested.length === 0 ? (
            <div className="card">
              <Empty>
                Deals need WTB requests from the last {REQUEST_WINDOW_DAYS} days, so adding an export of a WTB group
                helps most.
              </Empty>
            </div>
          ) : (
            suggested.slice(0, BEST_DEALS).map((pairing) => <DealCard key={pairing.id} pairing={pairing} />)
          )}
          {suggested.length > BEST_DEALS && (
            <button type="button" className="button button-large" onClick={() => go('pairings')}>
              See all {count(suggested.length)} deals
            </button>
          )}
        </section>
        <aside className="today-side" aria-label="Market pulse">
          <MovingRefs />
          <WantedNotOffered />
          <SellingFastest />
          <GroupsThisWeek />
        </aside>
      </div>

      <footer className="footnotes">
        <span>Everything stays on this machine.</span>
        <span>
          Sold comes from “sold” and “done” messages matched to the seller’s own live listings;{' '}
          {plural(data.unmatchedSold, 'marker')} could not be matched.
        </span>
        <span>vs median needs 3 or more asks for the ref.</span>
        <span>Stale means not reposted for 30 days.</span>
      </footer>
    </>
  )
}
